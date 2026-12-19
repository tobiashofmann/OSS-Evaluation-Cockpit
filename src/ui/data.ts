// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { ref } from 'vue';
import { RUN_ID_PATTERN, legacyToNew } from '../core/results';
import type { IndexData, ProjectData, ProjectSummary, RulesData, RunDetail, VariantsData } from '../core/results';
import type { Config } from '../core/types';
import { builtinVariantInfo } from '../core/variants';
import { withKnownRuleTypes, withKnownType } from '../core/projectTypes';

const cache = new Map<string, Promise<unknown>>();

/** Increases whenever cached data is dropped; pages watch it to reload. */
export const dataVersion = ref(0);

/** Drops all cached result files (after an evaluation or an edit on the local server). */
export function invalidateData(): void {
  cache.clear();
  dataVersion.value++;
}

/**
 * Loads a JSON file from the static `data/` folder (cached per session).
 * @param path path below `data/`, e.g. `index.json`
 * @throws Error if the request fails
 */
export function loadJson<T>(path: string): Promise<T> {
  let hit = cache.get(path);
  if (!hit) {
    hit = fetch(`./data/${path}`, { cache: 'no-store' }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for data/${path}`);
      return r.json();
    });
    cache.set(path, hit);
    hit.catch(() => cache.delete(path)); // allow retry after failure
  }
  return hit as Promise<T>;
}

/** Project overview (`data/index.json`). */
export async function loadIndex(): Promise<IndexData> {
  const index = await loadJson<IndexData>('index.json');
  return { ...index, projects: index.projects.map(withKnownType) };
}
/** Rule configuration snapshot (`data/rules.json`). */
export async function loadRules(): Promise<RulesData> {
  const data = await loadJson<RulesData>('rules.json');
  return { ...data, rules: Object.fromEntries(Object.entries(data.rules).map(([id, rule]) => [id, withKnownRuleTypes(rule)])) };
}
/**
 * Variant snapshot (`data/variants.json`). Data from before variants existed has no such file; then only the built-in
 * variant (all checks of `rules.json`) is offered.
 */
export async function loadVariantsData(): Promise<VariantsData> {
  try {
    return await loadJson<VariantsData>('variants.json');
  } catch {
    const rules = await loadRules();
    return { generatedAt: rules.generatedAt, variants: [builtinVariantInfo({ rules: rules.rules } as Config)] };
  }
}
const legacyDetails = new Map<string, RunDetail>();

/**
 * Summary of one project (`data/projects/<id>/index.json`). Data from before the run files existed is read from the
 * old single file and converted on the fly.
 * @param id project id
 */
export async function loadProject(id: string): Promise<ProjectSummary> {
  const key = encodeURIComponent(id);
  try {
    return withKnownType(await loadJson<ProjectSummary>(`projects/${key}/index.json`));
  } catch {
    const { summary, details } = legacyToNew(await loadJson<ProjectData>(`projects/${key}.json`));
    for (const [runId, detail] of details) legacyDetails.set(`${id}/${runId}`, detail);
    return withKnownType(summary);
  }
}

/**
 * Details of one run (`data/projects/<id>/runs/<runId>.json`).
 * @param id project id
 * @param runId run id
 * @throws Error if the run does not exist
 */
export async function loadRun(id: string, runId: string): Promise<RunDetail> {
  if (!RUN_ID_PATTERN.test(runId)) throw new Error(`Invalid run id "${runId}"`);
  const legacy = legacyDetails.get(`${id}/${runId}`);
  if (legacy) return legacy;
  return loadJson<RunDetail>(`projects/${encodeURIComponent(id)}/runs/${runId}.json`);
}

/**
 * Loads the result files of all projects in the index.
 * @param index loaded index
 */
export async function loadAllProjects(index: IndexData): Promise<ProjectSummary[]> {
  return Promise.all(index.projects.map((p) => loadProject(p.id)));
}

/**
 * Loads the Markdown notes of a project (`data/notes/<id>.md`).
 * @param id project id
 * @returns the text, or `null` if the project has no notes (404, or an HTML fallback page of a dev server)
 */
export async function loadNotes(id: string): Promise<string | null> {
  try {
    const res = await fetch(`./data/notes/${encodeURIComponent(id)}.md`, { cache: 'no-store' });
    if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
    return await res.text();
  } catch {
    return null;
  }
}
