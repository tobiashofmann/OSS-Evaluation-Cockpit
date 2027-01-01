// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { buildVariantsData, entryId, rebuildIndex, runEvaluation, validateAdHoc } from '../cli/evaluate';
import { deleteRun, readSummary, relabelRun, removeProject, writeJson, writeSummary } from '../cli/storage';
import type { AdHocVariant, EvaluateOptions } from '../cli/evaluate';
import { neededTokens } from '../cli/main';
import { withKeychainTokens } from '../cli/keychain';
import { deleteVariant, loadVariants, saveVariant, variantsDir } from '../cli/variants';
import { RUN_ID_PATTERN, projectId } from '../core/results';
import type { ProjectSummary, RulesData } from '../core/results';
import { publicUrl, webUrl } from '../core/hosts';
import { parseRepoUrl } from '../core/repoUrl';
import type { Config } from '../core/types';
import { ConfigError, parseConfigText, validateConfigData, validateVariantData } from '../core/validate';
import { DataError } from '../core/errors';
import { PROJECT_TYPES, isProjectType } from '../core/projectTypes';
import type { ProjectType } from '../core/projectTypes';
import { MAX_TAGS_PER_PROJECT, canonicalTag, hasTag, isTag, normalizeTags, sameTag } from '../core/tags';
import type { RepoEntry } from '../core/validate';
import { ADHOC_VARIANT_ID, ADHOC_VARIANT_NAME, DEFAULT_VARIANT_ID, DEFAULT_VARIANT_NAME, RESERVED_VARIANT_IDS, VARIANT_ID_PATTERN, slugifyVariantName } from '../core/variants';
import type { Variant } from '../core/variants';
import { JobManager } from './jobs';
import { MAX_NOTES_BODY_BYTES, MAX_NOTES_LENGTH, removeNotes, saveNotes } from './notes';
import { createQueue } from './queue';
import { ReposStore } from './store';
import { dependencyList, resolveDependencies } from './importer';
import { validateReposData } from '../core/validate';
import { NPM_NAME_PATTERN } from '../core/packageJson';

/** Options of {@link createApp}. */
export interface ServerOptions {
  configPath: string;
  reposPath: string;
  /** Folder of the result files (`index.json`, `projects/`). */
  dataDir: string;
  /** Folder of the built web app, served at `/`. */
  distDir?: string;
  /** Environment for tokens; defaults to `process.env` plus the macOS Keychain. */
  env?: Record<string, string | undefined>;
  /** Passed to the evaluation (tests inject fake providers). */
  providerFor?: EvaluateOptions['providerFor'];
  now?: () => Date;
  /** Fetch for the npm registry when importing a package.json (tests inject a fake). */
  fetch?: typeof fetch;
}

/** Error with an HTTP status and a machine-readable code, reported as JSON `{ error, message }`. */
class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const PROJECT_ID = /^[a-z0-9._-]+(__[a-z0-9._-]+)+$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v.trim() : undefined);

/**
 * Creates the local server: the web app, the live `data/` folder and the write API under `/api`. The server is meant for
 * `127.0.0.1` only: requests with a foreign Host or Origin are rejected, bodies must be JSON, and ids are validated.
 * Write requests run one after the other; while an evaluation runs, changes to projects, runs and variants are rejected
 * with 409 `busy` (ADR-016).
 * @param opts paths and injectable services
 * @returns an Express app (call `listen` yourself)
 */
export function createApp(opts: ServerOptions): express.Express {
  const app = express();
  const jobs = new JobManager();
  const now = opts.now ?? (() => new Date());
  const dataDir = resolve(opts.dataDir);

  const loadConfig = async (): Promise<Config> => validateConfigData(parseConfigText(await readFile(opts.configPath, 'utf8'), opts.configPath));
  const store = async (): Promise<ReposStore> => new ReposStore(opts.reposPath, await loadConfig());

  // ---- security: local use only
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (!LOCAL_HOST.test(req.headers.host ?? '')) return void res.status(403).json({ error: 'forbidden-host', message: 'Only local access is allowed.' });
    const origin = req.headers.origin;
    if (origin && originHost(origin) !== req.headers.host) return void res.status(403).json({ error: 'forbidden-origin', message: 'Cross-origin requests are not allowed.' });
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['content-length'] !== '0' && req.headers['content-type'] && !req.is('application/json')) {
      return void res.status(415).json({ error: 'json-only', message: 'Send JSON.' });
    }
    next();
  });
  // The first parser that matches reads the body, so the notes route keeps its larger limit.
  app.use('/api/projects/:id/notes', express.json({ limit: MAX_NOTES_BODY_BYTES }));
  app.use(express.json({ limit: '200kb' }));

  const api = express.Router();
  const wrap = (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) => (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
  const writes = createQueue();
  type Handler = (req: Request, res: Response) => Promise<void>;
  /** A write that is also allowed during an evaluation: it waits for the writes before it. */
  const queued = (fn: Handler) => wrap((req, res) => writes(() => fn(req, res)));
  /** A change to files an evaluation reads or writes: queued, and rejected while one runs. */
  const change = (fn: Handler) => queued(async (req, res) => {
    if (jobs.isRunning()) throw new ApiError(409, 'busy', 'An evaluation is running. Try again when it has finished.');
    await fn(req, res);
  });
  const projectIdParam = (req: Request): string => {
    const id = String(req.params.id);
    if (!PROJECT_ID.test(id)) throw new ApiError(400, 'bad-id', 'Invalid project id.');
    return id;
  };
  const variantIdParam = (req: Request): string => {
    const id = String(req.params.id);
    if (!VARIANT_ID_PATTERN.test(id)) throw new ApiError(400, 'bad-id', 'Invalid variant id.');
    return id;
  };
  /** Writes `variants.json` and `rules.json` if their content changes. A new timestamp alone would show up as a change in Git at every start. */
  const writeSnapshots = async (config: Config): Promise<void> => {
    const variants = await loadVariants(variantsDir(opts.configPath), config);
    const generatedAt = now().toISOString();
    const write = async <K extends string>(name: K, data: { generatedAt: string } & Record<K, unknown>): Promise<void> => {
      const file = resolve(dataDir, `${name}.json`);
      const current = await readFile(file, 'utf8').then((text) => JSON.parse(text) as Partial<Record<K, unknown>> | null).catch(() => undefined);
      // Compared as JSON text, because the file does not contain undefined properties.
      if (JSON.stringify(current?.[name]) !== JSON.stringify(data[name])) await writeJson(file, data);
    };
    await write('variants', buildVariantsData(config, variants, generatedAt));
    await write('rules', { generatedAt, rules: config.rules } satisfies RulesData);
  };

  /**
   * Makes sure the files the app reads exist, also for an empty or older data folder: every project of `repos.json`
   * without a result file is listed as "not evaluated". Existing results are not changed.
   */
  const prepareData = async (): Promise<void> => {
    const config = await loadConfig();
    await writeSnapshots(config);
    const generatedAt = now().toISOString();
    const repos = await (await store()).list();
    let added = false;
    for (const entry of repos) {
      if (await readSummary(dataDir, entryId(entry))) continue;
      await writeSummary(dataDir, await initialSummary(entry, dataDir));
      added = true;
    }
    if (added || !existsSync(resolve(dataDir, 'index.json'))) await rebuildIndex(dataDir, repos, generatedAt);
  };
  /**
   * Checks the summaries of the projects before a change is written. The index is rebuilt from all of them afterwards,
   * so a damaged one would stop the request when a part of the change is already saved.
   * @param entries projects of `repos.json`
   * @param except id of a project that may be damaged, because it is being deleted
   * @throws DataError if a summary is damaged
   */
  const requireReadableSummaries = async (entries: readonly RepoEntry[], except?: string): Promise<void> => {
    for (const entry of entries) if (entryId(entry) !== except) await readSummary(dataDir, entryId(entry));
  };
  const prepared = writes(prepareData).catch((error: unknown) => {
    console.error(`The data folder could not be prepared: ${error instanceof Error ? error.message : String(error)}`);
  });

  api.get('/capabilities', (_req, res) => {
    res.json({ write: true, flavor: 'server' });
  });

  // ---- projects
  const view = (e: RepoEntry): Record<string, unknown> => ({ id: entryId(e), ...e });

  api.get('/projects', wrap(async (_req, res) => {
    res.json({ projects: (await (await store()).list()).map(view) });
  }));

  api.post('/projects', change(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = parseRepoUrl(str(body.url) ?? '');
    if ('error' in parsed) {
      const messages = {
        invalid: 'This is not a valid URL. Use a repository URL such as https://github.com/owner/repository.',
        unsupported: 'Only GitHub and GitLab repositories are supported. Example: https://github.com/owner/repository.',
        incomplete: 'The URL must contain the owner and the repository, for example https://github.com/owner/repository.',
      } as const;
      throw new ApiError(400, parsed.error, messages[parsed.error]);
    }
    // The API token is sent to the host of the project. To keep it from leaking to a look-alike or plain-HTTP host, the
    // API only accepts the public hosts; Enterprise or self-managed instances are added by editing repos.json by hand.
    if (parsed.baseUrl !== publicUrl(parsed.platform)) {
      throw new ApiError(400, 'custom-host', 'Only https://github.com and https://gitlab.com can be added here. For other instances add the repository to config/repos.json (with baseUrl) and use a token for that instance.');
    }
    const entry: RepoEntry = {
      name: str(body.name) || `${parsed.owner}/${parsed.repo}`,
      type: projectType(body.type),
      ...(parsed.platform === 'gitlab' ? { platform: 'gitlab' as const } : {}),
      owner: parsed.owner,
      repo: parsed.repo,
      ...(str(body.description) ? { description: str(body.description) } : {}),
      ...(str(body.npmPackage) ? { npmPackage: str(body.npmPackage) } : {}),
    };
    const id = entryId(entry);
    const s = await store();
    const current = await s.list();
    const existing = current.find((e) => entryId(e) === id);
    if (existing) throw new ApiError(409, 'duplicate', `This repository is already in the list as "${existing.name}".`, { existing: existing.name, id });
    await requireReadableSummaries(current);
    const tags = body.tags === undefined ? [] : withKnownSpelling(tagList(body.tags), current);
    if (tags.length) entry.tags = tags;
    // Read before repos.json changes, so a damaged summary stops the request before anything is written.
    const summary = await initialSummary(entry, dataDir);
    const repos = await s.update((list) => [...list, entry]);
    await writeSummary(dataDir, summary);
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.status(201).json(view(entry));
  }));

  api.put('/projects/:id', change(async (req, res) => {
    const id = projectIdParam(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (body.url !== undefined) {
      const parsed = parseRepoUrl(str(body.url) ?? '');
      if ('error' in parsed || projectId(parsed.host, parsed.owner, parsed.repo) !== id) {
        throw new ApiError(400, 'url-locked', 'The repository URL of an existing project cannot be changed. Delete the project and add it again.');
      }
    }
    const type = body.type === undefined ? undefined : projectType(body.type);
    const requestedTags = body.tags === undefined ? undefined : tagList(body.tags);
    const s = await store();
    await requireReadableSummaries(await s.list());
    let updated: RepoEntry | undefined;
    const repos = await s.update((list) => list.map((e) => {
      if (entryId(e) !== id) return e;
      const name = str(body.name);
      const description = body.description === undefined ? e.description : str(body.description);
      const tags = requestedTags === undefined ? e.tags : withKnownSpelling(requestedTags, list.filter((x) => x !== e));
      updated = { ...e, name: name || e.name, ...(type ? { type } : {}), ...(description ? { description } : {}), ...(tags?.length ? { tags } : {}) };
      if (!description) delete updated.description;
      if (!tags?.length) delete updated.tags;
      return updated;
    }));
    if (!updated) throw new ApiError(404, 'not-found', 'Project not found.');
    await patchSummary(dataDir, id, { name: updated.name, type: updated.type, description: updated.description });
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.json(view(updated));
  }));

  api.delete('/projects/:id/runs/:runId', change(async (req, res) => {
    const id = projectIdParam(req);
    const runId = String(req.params.runId);
    if (!RUN_ID_PATTERN.test(runId)) throw new ApiError(400, 'bad-id', 'Invalid run id.');
    const repos = await (await store()).list();
    await requireReadableSummaries(repos);
    if (!(await deleteRun(dataDir, id, runId))) throw new ApiError(404, 'not-found', 'Run not found.');
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.json({ deleted: runId });
  }));

  // Notes are Markdown files in data/notes/<id>.md; they are read through /data like all other result files.
  api.put('/projects/:id/notes', queued(async (req, res) => {
    const id = projectIdParam(req);
    if (!(await (await store()).list()).some((e) => entryId(e) === id)) throw new ApiError(404, 'not-found', 'Project not found.');
    const markdown = (req.body as { markdown?: unknown } | undefined)?.markdown;
    if (typeof markdown !== 'string' || markdown.length > MAX_NOTES_LENGTH) {
      throw new ApiError(400, 'invalid-notes', `The notes must be text of at most ${MAX_NOTES_LENGTH} characters.`);
    }
    await saveNotes(dataDir, id, markdown);
    res.json({ saved: true, length: markdown.length });
  }));

  api.delete('/projects/:id', change(async (req, res) => {
    const id = projectIdParam(req);
    const s = await store();
    const current = await s.list();
    if (!current.some((e) => entryId(e) === id)) throw new ApiError(404, 'not-found', 'Project not found.');
    await requireReadableSummaries(current, id);
    // Deleting must also work for a project whose result file is damaged.
    const data = await readSummary(dataDir, id).catch((e: unknown) => {
      if (e instanceof DataError) return undefined;
      throw e;
    });
    const repos = await s.update((list) => list.filter((e) => entryId(e) !== id));
    await removeProject(dataDir, id);
    await removeNotes(dataDir, id);
    // Unlink the project from all variants.
    const config = await loadConfig();
    const dir = variantsDir(opts.configPath);
    for (const [vid, v] of await loadVariants(dir, config)) {
      if (v.projects.includes(id)) await saveVariant(dir, vid, { ...v, projects: v.projects.filter((p) => p !== id) });
    }
    await rebuildIndex(dataDir, repos, now().toISOString());
    await writeSnapshots(config);
    res.json({ deleted: id, deletedRuns: data?.runs.length ?? 0 });
  }));

  // ---- tags (ADR-008): a tag exists while at least one project in repos.json carries it
  const tagParam = (req: Request): string => {
    const tag = String(req.params.tag);
    if (!isTag(tag)) throw new ApiError(400, 'bad-tag', 'Invalid tag.');
    return tag;
  };

  /** Adds a tag to several projects; projects that already carry it are left as they are. */
  api.post('/tags/:tag/projects', change(async (req, res) => {
    const raw = tagParam(req);
    const ids = (req.body as { projectIds?: unknown } | undefined)?.projectIds;
    if (!Array.isArray(ids) || ids.length === 0 || ids.some((p) => typeof p !== 'string' || !PROJECT_ID.test(p))) throw new ApiError(400, 'bad-id', 'Invalid project id.');
    const s = await store();
    const list = await s.list();
    const unknown = ids.find((p) => !list.some((e) => entryId(e) === p));
    if (unknown) throw new ApiError(404, 'not-found', 'Project not found.');
    const tag = canonicalTag(list.flatMap((e) => e.tags ?? []), raw);
    const full = list.find((e) => ids.includes(entryId(e)) && !hasTag(e, tag) && (e.tags?.length ?? 0) >= MAX_TAGS_PER_PROJECT);
    if (full) throw new ApiError(400, 'too-many-tags', `"${full.name}" already has ${MAX_TAGS_PER_PROJECT} tags. Remove one first.`, { project: full.name });
    await requireReadableSummaries(list);
    const repos = await s.update((entries) => entries.map((e) => (ids.includes(entryId(e)) && !hasTag(e, tag) ? { ...e, tags: [...(e.tags ?? []), tag] } : e)));
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.json({ tag, projects: repos.filter((e) => hasTag(e, tag)).map(entryId) });
  }));

  /** Removes a tag from one project. */
  api.delete('/tags/:tag/projects/:id', change(async (req, res) => {
    const tag = tagParam(req);
    const id = projectIdParam(req);
    const s = await store();
    const list = await s.list();
    if (!list.some((e) => entryId(e) === id && hasTag(e, tag))) throw new ApiError(404, 'not-found', 'The project does not carry this tag.');
    await requireReadableSummaries(list);
    const repos = await s.update((entries) => entries.map((e) => (entryId(e) === id ? withoutTag(e, tag) : e)));
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.json({ tag, projects: repos.filter((e) => hasTag(e, tag)).map(entryId) });
  }));

  /** Removes a tag from all projects, which deletes the tag. */
  api.delete('/tags/:tag', change(async (req, res) => {
    const tag = tagParam(req);
    const s = await store();
    const list = await s.list();
    const count = list.filter((e) => hasTag(e, tag)).length;
    if (!count) throw new ApiError(404, 'not-found', 'Tag not found.');
    await requireReadableSummaries(list);
    const repos = await s.update((entries) => entries.map((e) => withoutTag(e, tag)));
    await rebuildIndex(dataDir, repos, now().toISOString());
    res.json({ deleted: tag, projects: count });
  }));

  // ---- import from a package.json (ADR-007)
  /** Resolves the dependencies of a package.json to repositories; writes nothing. */
  api.post('/import/resolve', wrap(async (req, res) => {
    const deps = dependencyList((req.body as { dependencies?: unknown } | undefined)?.dependencies);
    if (!deps) throw new ApiError(400, 'invalid-dependencies', 'Send the dependencies of a package.json: a list of name, spec and kind.');
    const existing = new Map((await (await store()).list()).map((e) => [entryId(e), e.name]));
    res.json(await resolveDependencies(deps, existing, opts.fetch ?? fetch));
  }));

  /**
   * Adds the chosen projects in one write and gives them (and chosen projects that exist already) the tags. A project
   * that cannot be added is reported in `skipped`; the others are still added.
   */
  api.post('/import', change(async (req, res) => {
    const body = (req.body ?? {}) as { projects?: unknown; tags?: unknown };
    if (!Array.isArray(body.projects) || body.projects.length === 0 || body.projects.length > 1000) throw new ApiError(400, 'invalid-import', 'Choose at least one project.');
    const tags = body.tags === undefined ? [] : tagList(body.tags);
    const config = await loadConfig();
    const s = await store();
    const current = await s.list();
    await requireReadableSummaries(current);
    const tagsInUse = current.flatMap((e) => e.tags ?? []);
    const wanted = tags.map((t) => canonicalTag(tagsInUse, t));
    const known = new Map(current.map((e) => [entryId(e), e]));
    const added: RepoEntry[] = [];
    const tagged = new Set<string>();
    const skipped: { url: string; reason: string }[] = [];
    for (const item of body.projects as Record<string, unknown>[]) {
      const url = str(item?.url) ?? '';
      const parsed = parseRepoUrl(url);
      if ('error' in parsed || parsed.baseUrl !== publicUrl(parsed.platform)) {
        skipped.push({ url, reason: 'invalid-url' });
        continue;
      }
      const id = projectId(parsed.host, parsed.owner, parsed.repo);
      const existing = known.get(id);
      if (existing) {
        const missing = wanted.filter((t) => !hasTag(existing, t));
        if (!missing.length) continue;
        if ((existing.tags?.length ?? 0) + missing.length > MAX_TAGS_PER_PROJECT) {
          skipped.push({ url, reason: 'too-many-tags' });
          continue;
        }
        existing.tags = [...(existing.tags ?? []), ...missing];
        tagged.add(id);
        continue;
      }
      if (!isProjectType(item.type)) {
        skipped.push({ url, reason: 'invalid-type' });
        continue;
      }
      const npmPackage = str(item.npmPackage);
      const entry: RepoEntry = {
        name: `${parsed.owner}/${parsed.repo}`, type: item.type,
        ...(parsed.platform === 'gitlab' ? { platform: 'gitlab' as const } : {}),
        owner: parsed.owner, repo: parsed.repo,
        ...(npmPackage && NPM_NAME_PATTERN.test(npmPackage) ? { npmPackage } : {}),
        ...(wanted.length ? { tags: wanted } : {}),
      };
      try {
        validateReposData({ repos: [entry] }, config);
      } catch (e) {
        if (!(e instanceof ConfigError)) throw e;
        skipped.push({ url, reason: 'invalid' });
        continue;
      }
      known.set(id, entry);
      added.push(entry);
    }
    if (added.length || tagged.size) {
      // Read before repos.json changes, so a damaged summary stops the request before anything is written.
      const summaries: ProjectSummary[] = [];
      for (const entry of added) summaries.push(await initialSummary(entry, dataDir));
      const repos = await s.update((list) => [...list.map((e) => known.get(entryId(e)) ?? e), ...added]);
      for (const summary of summaries) await writeSummary(dataDir, summary);
      await rebuildIndex(dataDir, repos, now().toISOString());
    }
    res.json({ added: added.map(entryId), tagged: [...tagged], skipped, tags: wanted });
  }));

  // ---- variants
  const toVariant = (body: Record<string, unknown>, fallback?: Variant): Variant => ({
    name: str(body.name) ?? fallback?.name ?? '',
    description: body.description === undefined ? fallback?.description : str(body.description) || undefined,
    infoTolerance: typeof body.infoTolerance === 'number' ? body.infoTolerance : (fallback?.infoTolerance ?? 0),
    optionalTolerance: typeof body.optionalTolerance === 'number' ? body.optionalTolerance : (fallback?.optionalTolerance ?? 0),
    rules: (body.rules as Variant['rules'] | undefined) ?? fallback?.rules ?? {},
    projects: Array.isArray(body.projects) ? (body.projects as string[]) : (fallback?.projects ?? []),
  });
  const validateOrThrow = (id: string, v: Variant, config: Config): void => {
    try {
      // Reuse the file validation so API and files accept exactly the same variants.
      const data: Record<string, unknown> = { name: v.name, infoTolerance: v.infoTolerance, optionalTolerance: v.optionalTolerance, rules: v.rules, projects: v.projects };
      if (v.description) data.description = v.description;
      validateVariantData(id, data, config);
    } catch (e) {
      if (e instanceof ConfigError) throw new ApiError(400, 'invalid-variant', e.problems.join(' '));
      throw e;
    }
  };

  api.get('/variants', wrap(async (_req, res) => {
    const variants = await loadVariants(variantsDir(opts.configPath), await loadConfig());
    res.json({ variants: [...variants].map(([id, v]) => ({ id, ...v })) });
  }));

  api.post('/variants', change(async (req, res) => {
    const config = await loadConfig();
    const variant = toVariant((req.body ?? {}) as Record<string, unknown>);
    if (!variant.name) throw new ApiError(400, 'invalid-variant', 'The variant needs a name.');
    const dir = variantsDir(opts.configPath);
    const existing = await loadVariants(dir, config);
    const base = slugifyVariantName(variant.name);
    if (!base || base === DEFAULT_VARIANT_ID) throw new ApiError(400, 'invalid-variant', 'Choose a name with letters or digits.');
    let id = base;
    for (let n = 2; existing.has(id) || RESERVED_VARIANT_IDS.has(id); n++) id = `${base}-${n}`;
    validateOrThrow(id, variant, config);
    const relabel = (req.body as { relabelRun?: { projectId?: unknown; at?: unknown } }).relabelRun;
    if (relabel && !PROJECT_ID.test(String(relabel.projectId ?? ''))) throw new ApiError(400, 'bad-id', 'Invalid project id.');
    if (relabel) await requireReadableSummaries(await (await store()).list());
    await saveVariant(dir, id, variant);
    // "Save run settings as variant": the ad hoc run is relabeled with the new variant (mock E4).
    if (relabel) {
      const run = (await readSummary(dataDir, String(relabel.projectId)))?.runs.find((r) => r.at === relabel.at && r.variantId === ADHOC_VARIANT_ID);
      if (run && (await relabelRun(dataDir, String(relabel.projectId), run.id, id, variant.name))) {
        await rebuildIndex(dataDir, await (await store()).list(), now().toISOString());
      }
    }
    await writeSnapshots(config);
    res.status(201).json({ id, ...variant });
  }));

  api.put('/variants/:id', change(async (req, res) => {
    const id = variantIdParam(req);
    const config = await loadConfig();
    const dir = variantsDir(opts.configPath);
    const current = (await loadVariants(dir, config)).get(id);
    if (!current) throw new ApiError(404, 'not-found', 'Variant not found.');
    const variant = toVariant((req.body ?? {}) as Record<string, unknown>, current);
    if (!variant.name) throw new ApiError(400, 'invalid-variant', 'The variant needs a name.');
    validateOrThrow(id, variant, config);
    await saveVariant(dir, id, variant);
    await writeSnapshots(config);
    res.json({ id, ...variant });
  }));

  api.delete('/variants/:id', change(async (req, res) => {
    const id = variantIdParam(req);
    if (!(await deleteVariant(variantsDir(opts.configPath), id))) throw new ApiError(404, 'not-found', 'Variant not found.');
    await writeSnapshots(await loadConfig());
    res.json({ deleted: id });
  }));

  const link = (add: boolean) => change(async (req, res) => {
    const id = variantIdParam(req);
    const projectId = add ? str((req.body as Record<string, unknown> | undefined)?.projectId) ?? '' : String(req.params.projectId);
    if (!PROJECT_ID.test(projectId)) throw new ApiError(400, 'bad-id', 'Invalid project id.');
    const config = await loadConfig();
    const dir = variantsDir(opts.configPath);
    const v = (await loadVariants(dir, config)).get(id);
    if (!v) throw new ApiError(404, 'not-found', 'Variant not found.');
    if (add && !(await (await store()).list()).some((e) => entryId(e) === projectId)) throw new ApiError(404, 'not-found', 'Project not found.');
    const projects = add ? [...new Set([...v.projects, projectId])] : v.projects.filter((p) => p !== projectId);
    await saveVariant(dir, id, { ...v, projects });
    await writeSnapshots(config);
    res.json({ id, projects });
  });
  api.post('/variants/:id/projects', link(true));
  api.delete('/variants/:id/projects/:projectId', link(false));

  // ---- evaluation
  // Queued, so a job never starts in the middle of another write.
  api.post('/evaluate', queued(async (req, res) => {
    const body = (req.body ?? {}) as { projectIds?: unknown; variantId?: unknown; adHoc?: unknown };
    // Without a list every project is evaluated, so a wrong value must not count as "no list".
    if (body.projectIds !== undefined && !Array.isArray(body.projectIds)) throw new ApiError(400, 'bad-id', 'The project ids must be a list.');
    const projectIds = Array.isArray(body.projectIds) ? body.projectIds.map(String) : undefined;
    if (projectIds?.some((p) => !PROJECT_ID.test(p))) throw new ApiError(400, 'bad-id', 'Invalid project id.');
    const variantId = body.variantId === undefined ? undefined : String(body.variantId);
    if (variantId !== undefined && variantId !== 'all' && variantId !== DEFAULT_VARIANT_ID && !VARIANT_ID_PATTERN.test(variantId)) throw new ApiError(400, 'bad-id', 'Invalid variant id.');
    const adHoc = body.adHoc as AdHocVariant | undefined;
    if (adHoc && (typeof adHoc.infoTolerance !== 'number' || (adHoc.optionalTolerance !== undefined && typeof adHoc.optionalTolerance !== 'number') || typeof adHoc.rules !== 'object' || adHoc.rules === null)) throw new ApiError(400, 'invalid-adhoc', 'The ad hoc selection is not valid.');
    if (adHoc) {
      try {
        validateAdHoc(adHoc, await loadConfig());
      } catch (e) {
        if (e instanceof ConfigError) throw new ApiError(400, 'invalid-adhoc', e.problems.join(' '));
        throw e;
      }
    }
    const named = variantId && variantId !== 'all' && variantId !== DEFAULT_VARIANT_ID ? (await loadVariants(variantsDir(opts.configPath), await loadConfig())).get(variantId)?.name : undefined;
    const label = adHoc ? ADHOC_VARIANT_NAME : variantId === 'all' ? 'All Variants' : (named ?? DEFAULT_VARIANT_NAME);

    const job = jobs.start(label, async (reporter) => {
      const env = opts.env ?? (await withKeychainTokens(process.env, await neededTokens(opts.reposPath)));
      await runEvaluation({
        configPath: opts.configPath, reposPath: opts.reposPath, outDir: dataDir, env, now: opts.now, providerFor: opts.providerFor,
        onlyProjects: projectIds, variant: variantId, adHoc,
        onProgress: (p) => reporter.progress(p),
        onResult: (r) => reporter.result(r.projectId, r.status),
      });
    });
    if (!job) throw new ApiError(409, 'busy', 'An evaluation is already running.');
    res.status(202).json(job);
  }));

  api.get('/jobs/current', (_req, res) => {
    res.json({ job: jobs.latest() ?? null });
  });
  api.get('/jobs/:id', (req, res) => {
    const job = jobs.get(String(req.params.id));
    if (!job) throw new ApiError(404, 'job-not-found', 'Job not found.');
    res.json(job);
  });
  api.use((_req, _res, next) => next(new ApiError(404, 'not-found', 'Unknown API route.')));
  app.use('/api', api);

  // ---- result files (always fresh) and the built app
  // The first page can ask for the data before it is prepared.
  app.use('/data', wrap(async (_req, _res, next) => (await prepared, next())));
  app.use('/data', express.static(dataDir, { etag: false, maxAge: 0, setHeaders: (res) => res.setHeader('Cache-Control', 'no-store') }));
  const dist = resolve(opts.distDir ?? 'dist');
  if (existsSync(dist)) app.use(express.static(dist));

  // Express recognizes an error handler by its four parameters.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) return void res.status(err.status).json({ error: err.code, message: err.message, ...err.extra });
    if (err instanceof ConfigError) return void res.status(400).json({ error: 'invalid-config', message: err.message });
    if (err instanceof DataError) return void res.status(500).json({ error: 'invalid-data', message: err.message });
    if ((err as { type?: string }).type === 'entity.parse.failed') return void res.status(400).json({ error: 'bad-json', message: 'The request body is not valid JSON.' });
    if ((err as { type?: string }).type === 'entity.too.large') return void res.status(413).json({ error: 'too-large', message: 'The request is too large.' });
    // Express sets a status for invalid requests, for example an address with invalid encoding.
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) return void res.status(status).json({ error: 'bad-request', message: 'The request is not valid.' });
    console.error(err);
    res.status(500).json({ error: 'internal', message: 'Unexpected error.' });
  });
  return app;
}

/**
 * The host of an `Origin` header.
 * @param origin header value, e.g. `http://127.0.0.1:5174`; `null` for sandboxed pages and `file://`
 * @returns the host, or `undefined` if the value is not a URL (such a request is rejected as cross-origin)
 */
function originHost(origin: string): string | undefined {
  try {
    return new URL(origin).host;
  } catch {
    return undefined;
  }
}

/**
 * The project type of a request body.
 * @throws ApiError if it is missing or unknown
 */
function projectType(value: unknown): ProjectType {
  if (isProjectType(value)) return value;
  throw new ApiError(400, 'invalid-type', `Choose a project type: ${PROJECT_TYPES.slice(0, -1).join(', ')} or ${PROJECT_TYPES.at(-1)}.`);
}

/**
 * The summary of a project that is added. Runs of an earlier evaluation are kept: the result files stay in the data
 * folder if the project was removed from `repos.json` by hand. Without runs the project is listed as "not evaluated".
 * @param entry the new entry of `repos.json`
 * @param dataDir result folder
 * @returns the summary to write
 * @throws DataError if the project has a damaged summary
 */
async function initialSummary(entry: RepoEntry, dataDir: string): Promise<ProjectSummary> {
  const platform = entry.platform ?? 'github';
  const baseUrl = webUrl(platform, entry.baseUrl);
  const previous = await readSummary(dataDir, entryId(entry));
  return {
    id: entryId(entry), name: entry.name, type: entry.type, platform, host: new URL(baseUrl).host, owner: entry.owner, repo: entry.repo,
    url: `${baseUrl}/${entry.owner}/${entry.repo}`, ...(entry.description ? { description: entry.description } : {}), runs: previous?.runs ?? [],
  };
}

async function patchSummary(dataDir: string, id: string, patch: { name: string; type: ProjectType; description?: string }): Promise<void> {
  const summary = await readSummary(dataDir, id);
  if (!summary) return;
  const next = { ...summary, name: patch.name, type: patch.type, description: patch.description };
  if (!patch.description) delete next.description;
  await writeSummary(dataDir, next);
}

/**
 * The tags of a request body.
 * @throws ApiError if the value is not a list of valid tags
 */
function tagList(value: unknown): string[] {
  const tags = normalizeTags(value);
  if (!tags) throw new ApiError(400, 'invalid-tags', `Use at most ${MAX_TAGS_PER_PROJECT} tags of up to 40 letters, digits, spaces or . _ & + -, each starting with a letter or digit.`);
  return tags;
}

/** Writes new tags in the spelling already used by other projects, so "frontend" joins "Frontend". */
function withKnownSpelling(tags: string[], others: readonly RepoEntry[]): string[] {
  const known = others.flatMap((e) => e.tags ?? []);
  return tags.map((t) => canonicalTag(known, t));
}

/** The entry without a tag; the `tags` key is dropped when the list becomes empty. */
function withoutTag(entry: RepoEntry, tag: string): RepoEntry {
  if (!hasTag(entry, tag)) return entry;
  const tags = (entry.tags ?? []).filter((t) => !sameTag(t, tag));
  const next: RepoEntry = { ...entry, tags };
  if (!tags.length) delete next.tags;
  return next;
}
