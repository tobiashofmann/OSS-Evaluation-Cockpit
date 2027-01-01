// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runRules } from '../core/engine';
import type { RuleEvent } from '../core/engine';
import { webUrl } from '../core/hosts';
import { loadPluginRules } from '../core/plugins';
import { countResults, projectId } from '../core/results';
import type { HistoryEntry, IndexData, IndexProject, ProjectSummary, RulesData, VariantInfo, VariantsData } from '../core/results';
import type { RuleResult } from '../core/types';
import { computeStatus } from '../core/status';
import type { Config, RepoRef, RuleContext } from '../core/types';
import { ConfigError, parseConfigText, requireTokens, validateConfigData, validateReposData, validateVariantData } from '../core/validate';
import type { RepoEntry } from '../core/validate';
import { ADHOC_VARIANT_ID, ADHOC_VARIANT_NAME, DEFAULT_VARIANT_ID, DEFAULT_VARIANT_NAME, builtinVariantInfo, countByType, defaultTolerances, mergeVariant, ruleSettings } from '../core/variants';
import type { Variant, VariantRuleOverride } from '../core/variants';
import { tokenVariable } from '../core/tokens';
import { createProvider } from '../providers';
import { precheck } from '../providers/precheck';
import type { RepoProvider } from '../providers/types';
import { createBuiltInRegistry } from '../rules';
import { addRun, readSummary, writeJson } from './storage';
import { loadVariants, variantsDir } from './variants';

/** Settings of a run with modified checks that is not saved as a variant. */
export interface AdHocVariant {
  rules: Record<string, VariantRuleOverride>;
  infoTolerance: number;
  /** Optional failures allowed for green or blue (ADR-008); default 0. */
  optionalTolerance?: number;
}

/** Progress report while a run is in progress. */
export interface Progress {
  /** 1-based position of the project being evaluated. */
  index: number;
  total: number;
  project: string;
  variantName: string;
  /** The rule currently running for this project: `done` of `total` rules have finished. */
  rule?: { id: string; title: string; done: number; total: number };
}

/** How many rules of a project run at the same time unless set otherwise. */
export const DEFAULT_CONCURRENCY = 4;

/** Detailed progress of a run: the run announces its projects, a project starts, a rule changes its state, a project is finished. */
export type EvaluationEvent =
  | { type: 'run-start'; projects: Pick<Progress, 'project' | 'variantName'>[] }
  | ({ type: 'project-start' } & Omit<Progress, 'rule'>)
  | { type: 'rule'; rule: RuleEvent }
  | ({ type: 'project-done'; status: HistoryEntry['status']; counts: HistoryEntry['counts']; error?: string } & Omit<Progress, 'rule'>);

/** Options of {@link runEvaluation}. */
export interface EvaluateOptions {
  configPath: string;
  reposPath: string;
  /** Output directory, usually `data`. */
  outDir: string;
  env?: Record<string, string | undefined>;
  /** Clock; defaults to the current time. */
  now?: () => Date;
  /** Provider factory; injectable for tests. */
  providerFor?: (repo: RepoRef, baseUrl: string | undefined) => RepoProvider;
  log?: (message: string) => void;
  /** Evaluate only these projects (ids like `github.com__o__r`). */
  onlyProjects?: string[];
  /** `default` (default), a variant id, or `all` = default for every project plus each variant for its linked projects. */
  variant?: string;
  /** Run with modified checks; needs `onlyProjects`. Recorded as variant `adhoc`. */
  adHoc?: AdHocVariant;
  onProgress?: (progress: Progress) => void;
  /** Detailed progress. If set, the result line per project is not written to `log`. */
  onEvent?: (event: EvaluationEvent) => void;
  /** Time limit of one API request in ms. Default 30 s. */
  timeoutMs?: number;
  /** Rules of a project that run at the same time. Default {@link DEFAULT_CONCURRENCY}. */
  concurrency?: number;
  /** Called after each project/variant result with the new status; `error` is set if the project could not be read. */
  onResult?: (result: { projectId: string; variantId: string; status: HistoryEntry['status']; error?: string }) => void;
}

async function readJsonOrYaml(path: string): Promise<unknown> {
  return parseConfigText(await readFile(path, 'utf8'), path);
}

/**
 * Applies `repos.json` -> `default` overrides: the configured result replaces the computed one.
 * @param results results of the executed rules
 * @param overrides `default` entry of the repo
 */
export function applyDefaults(results: RuleResult[], overrides: RepoEntry['default']): RuleResult[] {
  if (!overrides) return results;
  return results.map((r) => {
    const o = overrides[r.id];
    if (!o) return r;
    const next: RuleResult = { ...r, result: o.result };
    delete next.error;
    delete next.reason;
    return next;
  });
}

/** One batch: a variant applied to a list of projects. */
interface Plan {
  variantId: string;
  variantName: string;
  config: Config;
  infoTolerance: number;
  optionalTolerance: number;
  entries: RepoEntry[];
  /** Overrides of an ad hoc run; stored with the history entry. */
  settings?: Record<string, VariantRuleOverride>;
}

/**
 * Project id of a `repos.json` entry (`host__owner__repo`).
 * @param e repository entry
 */
export const entryId = (e: RepoEntry): string => projectId(new URL(webUrl(e.platform ?? 'github', e.baseUrl)).host, e.owner, e.repo);

/**
 * Checks the settings of an ad hoc run like those of a saved variant.
 * @param adHoc settings chosen for one run
 * @param config validated base config
 * @throws ConfigError for unknown rules, wrong thresholds or tolerance
 */
export function validateAdHoc(adHoc: AdHocVariant, config: Config): void {
  validateVariantData(ADHOC_VARIANT_ID, { name: ADHOC_VARIANT_NAME, infoTolerance: adHoc.infoTolerance, optionalTolerance: adHoc.optionalTolerance ?? 0, rules: adHoc.rules }, config);
}

/**
 * Builds the batches of a run from the options.
 * @throws ConfigError for unknown projects or variants, or an ad hoc run without projects
 */
function buildPlans(
  opts: EvaluateOptions, config: Config, entries: RepoEntry[], variants: Map<string, Variant>,
): Plan[] {
  const only = opts.onlyProjects;
  const byId = new Map(entries.map((e) => [entryId(e), e]));
  const pick = (ids: readonly string[] | undefined): RepoEntry[] => {
    if (!ids) return entries;
    const unknown = ids.filter((id) => !byId.has(id));
    if (unknown.length) throw new ConfigError(unknown.map((id) => `Unknown project "${id}"`));
    return ids.map((id) => byId.get(id)!);
  };
  const defaultPlan = (ids?: readonly string[]): Plan => ({ variantId: DEFAULT_VARIANT_ID, variantName: DEFAULT_VARIANT_NAME, config, ...defaultTolerances(config), entries: pick(ids) });
  const variantPlan = (id: string, ids?: readonly string[]): Plan => {
    const v = variants.get(id);
    if (!v) throw new ConfigError([`Unknown variant "${id}"`]);
    return { variantId: id, variantName: v.name, config: mergeVariant(config, v), infoTolerance: v.infoTolerance, optionalTolerance: v.optionalTolerance, entries: pick(ids ?? v.projects.filter((p) => byId.has(p))) };
  };

  if (opts.adHoc) {
    if (!only?.length) throw new ConfigError(['An ad hoc run needs at least one project']);
    validateAdHoc(opts.adHoc, config);
    return [{ variantId: ADHOC_VARIANT_ID, variantName: ADHOC_VARIANT_NAME, config: mergeVariant(config, opts.adHoc), infoTolerance: opts.adHoc.infoTolerance, optionalTolerance: opts.adHoc.optionalTolerance ?? 0, entries: pick(only), settings: opts.adHoc.rules }];
  }
  const which = opts.variant ?? DEFAULT_VARIANT_ID;
  if (which === DEFAULT_VARIANT_ID) return [defaultPlan(only)];
  if (which === 'all') return [defaultPlan(only), ...[...variants.keys()].map((id) => variantPlan(id, only))].filter((p) => p.entries.length > 0);
  return [variantPlan(which, only)];
}

/**
 * Reads one project per token, so a rejected token stops the run before it has written anything. Otherwise every
 * project would be stored as "not evaluated". Other errors are left to the evaluation of the project.
 * @param entries projects of the run
 * @param providerOf provider of a project; it keeps the answer for the evaluation
 * @throws ConfigError naming the variables of the rejected tokens
 */
async function requireAcceptedTokens(entries: readonly RepoEntry[], providerOf: (entry: RepoEntry) => RepoProvider): Promise<void> {
  const firstPerToken = new Map<string, RepoEntry>();
  for (const entry of entries) {
    const variable = tokenVariable(entry.platform ?? 'github', entry.baseUrl);
    if (!firstPerToken.has(variable)) firstPerToken.set(variable, entry);
  }
  const problems: string[] = [];
  for (const [variable, entry] of firstPerToken) {
    const check = await precheck(providerOf(entry));
    if (!check.ok && check.status === 401) problems.push(`${webUrl(entry.platform ?? 'github', entry.baseUrl)} rejected the token "${variable}" (HTTP 401). It is wrong, expired or revoked; create a new one`);
  }
  if (problems.length) throw new ConfigError(problems);
}

/**
 * Evaluates repositories against the rules and writes the result files: per project a summary
 * (`projects/<id>/index.json`, runs newest first) and one file per run (ADR-009), then `index.json` (latest run of every
 * known project), `rules.json` and `variants.json`. Config is validated before any
 * API call; a failing repo or rule never stops the others.
 * @param opts paths, environment, project/variant selection and injectable services
 * @returns the written index
 * @throws ConfigError if a config file is invalid, a token is missing or rejected, or a project/variant is unknown
 * @throws DataError if a result file is damaged; checked for all projects before the first API call
 */
export async function runEvaluation(opts: EvaluateOptions): Promise<IndexData> {
  const log = opts.log ?? (() => undefined);
  const env = opts.env ?? process.env;
  const now = opts.now ?? (() => new Date());

  const config: Config = validateConfigData(await readJsonOrYaml(opts.configPath));
  const repos = validateReposData(await readJsonOrYaml(opts.reposPath), config);
  const variants = await loadVariants(variantsDir(opts.configPath), config);
  const plans = buildPlans(opts, config, repos.repos, variants);
  requireTokens({ repos: [...new Map(plans.flatMap((p) => p.entries).map((e) => [entryId(e), e])).values()] }, env);

  const registry = createBuiltInRegistry();
  const baseDir = dirname(resolve(opts.configPath));
  const plugins = (config.pluginRules ?? []).map((p) => (p.startsWith('.') ? pathToFileURL(resolve(baseDir, p)).href : p));
  await loadPluginRules(plugins, registry);
  for (const id of Object.keys(config.rules)) if (!registry.get(id)) log(`Warning: config.rules.${id} has no rule implementation`);
  // All summaries are read first (the index needs every one), so a damaged file costs no API quota and stops the run
  // before it has written anything.
  for (const entry of repos.repos) await readSummary(opts.outDir, entryId(entry));

  const providers = new Map<string, RepoProvider>();
  const repoRef = (entry: RepoEntry): RepoRef => ({ platform: entry.platform ?? 'github', owner: entry.owner, repo: entry.repo, npmPackage: entry.npmPackage, projectType: entry.type, disabledRules: entry.disabledRules });
  /** The provider of a project, shared by all variants of the run. */
  const providerOf = (entry: RepoEntry): RepoProvider => {
    const id = entryId(entry);
    let provider = providers.get(id);
    if (!provider) providers.set(id, (provider = (opts.providerFor ?? ((r, b) => createProvider(r, b, env, opts.timeoutMs)))(repoRef(entry), entry.baseUrl)));
    return provider;
  };
  await requireAcceptedTokens(plans.flatMap((p) => p.entries), providerOf);

  const total = plans.reduce((n, p) => n + p.entries.length, 0);
  let done = 0;
  opts.onEvent?.({ type: 'run-start', projects: plans.flatMap((p) => p.entries.map((e) => ({ project: e.name, variantName: p.variantName }))) });
  for (const plan of plans) {
    for (const entry of plan.entries) {
      const platform = entry.platform ?? 'github';
      const id = entryId(entry);
      const progress: Progress = { index: ++done, total, project: entry.name, variantName: plan.variantName };
      opts.onProgress?.(progress);
      opts.onEvent?.({ type: 'project-start', ...progress });
      const repo = repoRef(entry);
      const provider = providerOf(entry);
      const at = now().toISOString();
      const variantMeta = { variantId: plan.variantId, variantName: plan.variantName, infoTolerance: plan.infoTolerance, optionalTolerance: plan.optionalTolerance, ...(plan.settings ? { settings: plan.settings } : {}) };

      let historyEntry: HistoryEntry;
      const check = await precheck(provider);
      if (!check.ok) {
        if (!opts.onEvent) log(`${id}: ${check.reason}, all rules skipped`);
        historyEntry = { at, status: 'none', counts: countResults([]), results: [], error: check.reason, ...variantMeta };
      } else {
        const ctx: RuleContext = { repo, provider, services: { now, timeoutMs: opts.timeoutMs } };
        const computed = await runRules(ctx, plan.config, registry, (m) => log(`${id}: ${m}`), (rule) => opts.onProgress?.({ ...progress, rule }), {
          concurrency: opts.concurrency ?? DEFAULT_CONCURRENCY,
          onState: (rule) => opts.onEvent?.({ type: 'rule', rule }),
        });
        const results = applyDefaults(computed, entry.default);
        historyEntry = { at, status: computeStatus(results, { infoTolerance: plan.infoTolerance, optionalTolerance: plan.optionalTolerance }), counts: countResults(results), results, ...variantMeta };
        if (!opts.onEvent) log(`${id} [${plan.variantName}]: ${historyEntry.status} (${historyEntry.counts.passed} passed, ${historyEntry.counts.failed} failed)`);
      }

      const baseUrl = webUrl(platform, entry.baseUrl);
      const meta = {
        id, name: entry.name, type: entry.type, platform, host: new URL(baseUrl).host, owner: entry.owner, repo: entry.repo,
        url: `${baseUrl}/${entry.owner}/${entry.repo}`, ...(entry.description ? { description: entry.description } : {}),
      };
      const previous = await readSummary(opts.outDir, id);
      const summary: ProjectSummary = { ...meta, runs: previous?.runs ?? [] };
      await addRun(opts.outDir, summary, historyEntry, config.retention?.maxRunsPerProject);
      opts.onEvent?.({ type: 'project-done', ...progress, status: historyEntry.status, counts: historyEntry.counts, ...(historyEntry.error ? { error: historyEntry.error } : {}) });
      opts.onResult?.({ projectId: id, variantId: plan.variantId, status: historyEntry.status, ...(historyEntry.error ? { error: historyEntry.error } : {}) });
    }
  }

  const generatedAt = now().toISOString();
  const index = await rebuildIndex(opts.outDir, repos.repos, generatedAt);
  const rules: RulesData = { generatedAt, rules: config.rules };
  await writeJson(resolve(opts.outDir, 'rules.json'), rules);
  await writeJson(resolve(opts.outDir, 'variants.json'), buildVariantsData(config, variants, generatedAt));
  return index;
}

/**
 * Rebuilds `index.json` from the project files: every project of `repos.json` that has a result file is listed with its
 * newest run (whichever variant made it); a project file without runs is listed as "not evaluated".
 * @param outDir data folder
 * @param entries repositories in display order
 * @param generatedAt timestamp for the index
 * @returns the written index
 */
export async function rebuildIndex(outDir: string, entries: readonly RepoEntry[], generatedAt: string): Promise<IndexData> {
  const projects: IndexProject[] = [];
  for (const entry of entries) {
    const data = await readSummary(outDir, entryId(entry));
    if (!data) continue;
    const latest = data.runs[0];
    projects.push({
      id: data.id, name: data.name, type: entry.type, platform: data.platform, host: data.host, owner: data.owner, repo: data.repo, url: data.url,
      description: data.description, status: latest?.status ?? 'none', counts: latest?.counts ?? countResults([]), at: latest?.at ?? '',
      variantId: latest?.variantId, variantName: latest?.variantName, ...(entry.tags?.length ? { tags: entry.tags } : {}),
    });
  }
  const index: IndexData = { generatedAt, projects };
  await writeJson(resolve(outDir, 'index.json'), index);
  return index;
}

/**
 * Builds the `variants.json` snapshot: the built-in variant first, then the saved ones.
 * @param config base config
 * @param variants saved variants by id
 * @param generatedAt timestamp
 */
export function buildVariantsData(config: Config, variants: Map<string, Variant>, generatedAt: string): VariantsData {
  const list: VariantInfo[] = [builtinVariantInfo(config)];
  for (const [id, v] of variants) {
    const merged = mergeVariant(config, v);
    list.push({ id, name: v.name, description: v.description, infoTolerance: v.infoTolerance, optionalTolerance: v.optionalTolerance, counts: countByType(merged), projects: v.projects, rules: ruleSettings(merged) });
  }
  return { generatedAt, variants: list };
}
