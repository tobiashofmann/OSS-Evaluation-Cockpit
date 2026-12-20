// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { ProjectType } from './projectTypes';
import type { Complexity, Platform, Prio, RuleReason, RuleResult } from './types';
import { computeScore } from './status';
import type { Status } from './status';
import { DEFAULT_VARIANT_ID } from './variants';

/** Pass/fail counts per priority of one run (prio 0 included, without traffic light). */
export interface Counts {
  passed: number;
  failed: number;
  /** Results that could not be determined (subset of `failed`). */
  errors: number;
  /** Score in percent (see `computeScore`), stored with a run; missing if nothing was rated. */
  score?: number;
}

/** One evaluation run of a project. */
export interface HistoryEntry {
  /** ISO timestamp of the run. */
  at: string;
  status: Status;
  counts: Counts;
  results: RuleResult[];
  /** Set when the project could not be evaluated at all (e.g. 404); then `results` is empty. */
  error?: string;
  /** `default` (config.json), a variant id, or `adhoc` for a run with modified checks. Missing in old data = `default`. */
  variantId?: string;
  variantName?: string;
  /** Informative failures allowed for green in this run. */
  infoTolerance?: number;
  /** Optional failures allowed for green or blue in this run (ADR-008); missing in older data = 0. */
  optionalTolerance?: number;
  /** Rule overrides of an ad hoc run, so it can be repeated or saved as a variant. */
  settings?: Record<string, { enabled?: boolean; config?: Record<string, unknown> }>;
}

/** Legacy result file of one project (`data/projects/<id>.json`, before ADR-009); history is newest first. */
export interface ProjectData {
  id: string;
  name: string;
  /** Project type; missing in data written before types existed. */
  type?: ProjectType;
  platform: Platform;
  host: string;
  owner: string;
  repo: string;
  url: string;
  description?: string;
  history: HistoryEntry[];
}

/** Summary row in `data/index.json`. */
export interface IndexProject {
  id: string;
  name: string;
  /** Project type; missing in data written before types existed. */
  type?: ProjectType;
  platform: Platform;
  host: string;
  owner: string;
  repo: string;
  url: string;
  status: Status;
  counts: Counts;
  at: string;
  description?: string;
  variantId?: string;
  variantName?: string;
  /** Tags from `repos.json` (ADR-008); missing if the project has none. */
  tags?: string[];
}

/** `data/index.json`: list of all projects with their latest status. */
export interface IndexData {
  generatedAt: string;
  /** `true` for demo data created by `npm run sample-data`. */
  sample?: boolean;
  projects: IndexProject[];
}

/**
 * Counts passed, failed and undeterminable results.
 * @param results rule results
 */
export function countResults(results: readonly RuleResult[]): Counts {
  return {
    passed: results.filter((r) => r.result).length,
    failed: results.filter((r) => !r.result).length,
    errors: results.filter((r) => r.error !== undefined).length,
  };
}

/**
 * Stable project id and file name: `host__owner__repo` (slashes of GitLab sub groups become `__`).
 * @param host instance host, e.g. `github.com`
 * @param owner owner or namespace
 * @param repo repository name
 */
export function projectId(host: string, owner: string, repo: string): string {
  return `${host}/${owner}/${repo}`.toLowerCase().replace(/\//g, '__');
}

/** One rule as shown in the UI (`data/rules.json`). */
export interface RuleInfo {
  title: string;
  description: string;
  prio: Prio;
  /** General effort to fulfil the rule; missing if not rated. */
  complexity?: Complexity;
  enabled: boolean;
  platforms?: Platform[];
  projectTypes?: ProjectType[];
  /** Thresholds from `config.rules.ruleN.config`. */
  config: Record<string, unknown>;
}

/** `data/rules.json`: snapshot of the rule configuration, written by a run and refreshed by the local server when it changes. */
export interface RulesData {
  generatedAt: string;
  rules: Record<string, RuleInfo>;
}

/** Number of enabled rules per type (prio 1 = mandatory, 2 = optional, 3 = informative). */
export interface TypeCounts {
  mandatory: number;
  optional: number;
  informative: number;
}

/** A variant as shown in the UI (`data/variants.json`); the built-in one has `builtin: true`. */
export interface VariantInfo {
  id: string;
  name: string;
  description?: string;
  builtin?: boolean;
  infoTolerance: number;
  optionalTolerance: number;
  counts: TypeCounts;
  /** Ids of linked projects. */
  projects: string[];
  /** Effective rule settings of the variant. */
  rules: Record<string, { enabled: boolean; config: Record<string, unknown> }>;
}

/** `data/variants.json`: snapshot of the built-in and saved variants. */
export interface VariantsData {
  generatedAt: string;
  variants: VariantInfo[];
}

// ---- storage layout: one summary per project and one file per run (ADR-009)

/** A rule result as stored in a run file: no title or description (they come from `rules.json`). */
export interface StoredResult {
  id: string;
  prio: Prio;
  result: boolean;
  /** Set when the rule could not be determined; `result` is then `false`. */
  error?: string;
  /** Why the rule came to its result (ADR-003). */
  reason?: RuleReason;
}

/** A failed rule of a run, kept in the summary so dashboards need no run files. */
export interface FailedRule {
  id: string;
  prio: Prio;
}

/** One entry of `data/projects/<id>/index.json` -> `runs` (newest first). */
export interface RunSummary {
  /** Run id, also the file name `runs/<id>.json`. */
  id: string;
  at: string;
  status: Status;
  counts: Counts;
  variantId?: string;
  variantName?: string;
  infoTolerance?: number;
  optionalTolerance?: number;
  /** Set when the project could not be evaluated at all. */
  error?: string;
  failed: FailedRule[];
}

/** `data/projects/<id>/runs/<runId>.json`: the details of one run. */
export interface RunDetail {
  id: string;
  results: StoredResult[];
  /** Rule overrides of an ad hoc run, so it can be repeated or saved as a variant. */
  settings?: HistoryEntry['settings'];
}

/** `data/projects/<id>/index.json`: the project and the summaries of all its runs. */
export interface ProjectSummary {
  id: string;
  name: string;
  /** Project type; missing in data written before types existed. */
  type?: ProjectType;
  platform: Platform;
  host: string;
  owner: string;
  repo: string;
  url: string;
  description?: string;
  runs: RunSummary[];
}

/** Allowed run ids: compact UTC timestamp, then the variant id (and an optional counter). */
export const RUN_ID_PATTERN = /^\d{8}T\d{6}Z-[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Builds the run id from the timestamp and the variant, unique among `taken` (a counter is appended on a collision).
 * @param at ISO timestamp of the run
 * @param variantId variant of the run (`default` if missing)
 * @param taken ids that already exist for the project
 */
export function runIdFor(at: string, variantId: string | undefined, taken: ReadonlySet<string>): string {
  const stamp = new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const base = `${stamp}-${variantId ?? DEFAULT_VARIANT_ID}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * The summary line of a run.
 * @param entry result of one evaluation
 * @param id run id
 */
export function summarize(entry: HistoryEntry, id: string): RunSummary {
  const score = computeScore(entry.results, entry);
  return {
    id, at: entry.at, status: entry.status, counts: { ...entry.counts, ...(score === undefined ? {} : { score }) },
    ...(entry.variantId ? { variantId: entry.variantId } : {}),
    ...(entry.variantName ? { variantName: entry.variantName } : {}),
    ...(entry.infoTolerance !== undefined ? { infoTolerance: entry.infoTolerance } : {}),
    ...(entry.optionalTolerance !== undefined ? { optionalTolerance: entry.optionalTolerance } : {}),
    ...(entry.error ? { error: entry.error } : {}),
    failed: entry.results.filter((r) => !r.result).map((r) => ({ id: r.id, prio: r.prio })),
  };
}

/**
 * The run file content: results without titles and descriptions.
 * @param entry result of one evaluation
 * @param id run id
 */
export function toDetail(entry: HistoryEntry, id: string): RunDetail {
  return {
    id,
    results: entry.results.map((r) => ({ id: r.id, prio: r.prio, result: r.result, ...(r.error ? { error: r.error } : {}), ...(r.reason ? { reason: r.reason } : {}) })),
    ...(entry.settings ? { settings: entry.settings } : {}),
  };
}

/**
 * Converts a legacy project file (all runs in one array) to the summary and the run files.
 * Run ids are assigned from the oldest run on, so converting the same file twice gives the same ids.
 * @param project legacy project data
 */
export function legacyToNew(project: ProjectData): { summary: ProjectSummary; details: Map<string, RunDetail> } {
  const taken = new Set<string>();
  const details = new Map<string, RunDetail>();
  const runs: RunSummary[] = [];
  for (const entry of [...project.history].reverse()) {
    const id = runIdFor(entry.at, entry.variantId, taken);
    taken.add(id);
    details.set(id, toDetail(entry, id));
    runs.unshift(summarize(entry, id));
  }
  const summary: ProjectSummary = {
    id: project.id, name: project.name, ...(project.type ? { type: project.type } : {}), platform: project.platform, host: project.host, owner: project.owner, repo: project.repo,
    url: project.url, ...(project.description ? { description: project.description } : {}), runs,
  };
  return { summary, details };
}

/**
 * Counts per type (prio 1, 2, 3) of the failed rules of a run.
 * @param run run summary
 */
export function failedTypeCounts(run: Pick<RunSummary, 'failed'>): TypeCounts {
  const n = (p: number): number => run.failed.filter((f) => f.prio === p).length;
  return { mandatory: n(1), optional: n(2), informative: n(3) };
}
