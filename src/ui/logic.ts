// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { MAX_TAGS_PER_PROJECT, hasTag, isTag, sameTag } from '../core/tags';
import type { DependencyKind, ImportCandidate } from '../core/packageJson';
import { estimateApiCost } from '../core/apiCost';
import { appliesToProjectType } from '../core/projectTypes';
import type { ProjectType } from '../core/projectTypes';
import { failedTypeCounts } from '../core/results';
import type { IndexProject, ProjectSummary, RulesData, RunDetail, RunSummary, TypeCounts, VariantInfo } from '../core/results';
import { STATUS_ORDER, type Status } from '../core/status';
import type { Prio, RuleResult } from '../core/types';
import { ADHOC_VARIANT_ID, DEFAULT_VARIANT_ID } from '../core/variants';

/** How a rule result changed compared to the previous run. */
export type Change = 'first' | 'unchanged' | 'nowPassing' | 'nowFailing';

/**
 * Compares a result with the same rule in the previous run.
 * @param result result of the current run
 * @param previous previous run, if any
 */
export function changeOf(result: { id: string; result: boolean }, previous: { results: readonly { id: string; result: boolean }[] } | undefined): Change {
  if (!previous) return 'first';
  const before = previous.results.find((r) => r.id === result.id);
  if (!before) return 'first';
  if (before.result === result.result) return 'unchanged';
  return result.result ? 'nowPassing' : 'nowFailing';
}

/**
 * Counts, per rule, how many runs have a failed result.
 * @param runs latest run of each project
 * @param scoredOnly leave out rules that are not scored (prio 0)
 * @returns map of rule id to number of failing projects, only failing rules
 */
export function failureCounts(runs: readonly Pick<RunSummary, 'failed'>[], scoredOnly = false): Map<string, number> {
  const out = new Map<string, number>();
  for (const run of runs) for (const f of run.failed) if (!scoredOnly || f.prio !== 0) out.set(f.id, (out.get(f.id) ?? 0) + 1);
  return out;
}

/** Which projects the card "Score by Project" shows. */
export type ScoreSelection = 'latest' | 'top' | 'average' | 'worst';
/** The choices of the card in display order; the first one is the default. */
export const SCORE_SELECTIONS: readonly ScoreSelection[] = ['latest', 'top', 'average', 'worst'];

/**
 * Picks the projects with a score for the card "Score by Project".
 * @param projects projects with their latest result
 * @param selection `latest`: newest test first; `top`: highest score first; `worst`: lowest score first; `average`:
 * the projects closest to the average score of all projects, highest first
 * @param limit most projects to return
 * @returns projects with their pass rate; projects without a result are left out
 */
export function selectScores<P extends Pick<IndexProject, 'name' | 'counts' | 'at'>>(projects: readonly P[], selection: ScoreSelection, limit = 10): { project: P; rate: number }[] {
  const scored = projects.flatMap((project) => {
    const rate = project.counts.score;
    return rate === undefined ? [] : [{ project, rate }];
  }).sort((a, b) => a.project.name.localeCompare(b.project.name));
  const highest = (a: { rate: number }, b: { rate: number }): number => b.rate - a.rate;
  if (selection === 'latest') return scored.sort((a, b) => b.project.at.localeCompare(a.project.at)).slice(0, limit);
  if (selection === 'top') return scored.sort(highest).slice(0, limit);
  if (selection === 'worst') return scored.sort((a, b) => a.rate - b.rate).slice(0, limit);
  const average = scored.reduce((sum, s) => sum + s.rate, 0) / scored.length;
  return scored.sort((a, b) => Math.abs(a.rate - average) - Math.abs(b.rate - average)).slice(0, limit).sort(highest);
}

/**
 * Sorts rule ids: plugin rule ids alphabetically first, then built-in ids numerically (`rule2` before `rule10`).
 */
export function compareRuleIds(a: string, b: string): number {
  const na = /^rule(\d+)$/.exec(a)?.[1];
  const nb = /^rule(\d+)$/.exec(b)?.[1];
  if (na === undefined && nb === undefined) return a.localeCompare(b);
  if (na === undefined) return -1; // plugin rules first, built-in rules in numeric order
  if (nb === undefined) return 1;
  return Number(na) - Number(nb);
}

/**
 * Number of failed checks per type (prio 1 = mandatory, 2 = optional, 3 = informative); prio 0 is not counted.
 * @param run summary of one run
 */
export function failedByType(run: Pick<RunSummary, 'failed'>): TypeCounts {
  return failedTypeCounts(run);
}

/**
 * Difference in score points to the previous run.
 * @param current score of this run (0-100) or `undefined`
 * @param previous score of the previous run
 * @returns signed difference, or `undefined` if one score is missing
 */
export function scoreDelta(current: number | undefined, previous: number | undefined): number | undefined {
  return current === undefined || previous === undefined ? undefined : current - previous;
}

/**
 * Deep copy of plain JSON data. `structuredClone` cannot copy Vue reactive proxies, JSON round trip can.
 * @param value JSON-compatible value
 */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Period choices of the results dashboard. */
export type Period = '30d' | '90d' | '12m' | 'all' | 'custom';

/** A run summary together with its project. */
export interface FlatRun {
  project: ProjectSummary;
  run: RunSummary;
  time: number;
}

/**
 * Flattens all runs of all projects, newest first.
 * @param projects project result files
 */
export function flattenRuns(projects: readonly ProjectSummary[]): FlatRun[] {
  return projects
    .flatMap((project) => project.runs.map((run) => ({ project, run, time: new Date(run.at).getTime() })))
    .filter((r) => !Number.isNaN(r.time))
    .sort((a, b) => b.time - a.time);
}

/**
 * Time range of a period.
 * @param period chosen period
 * @param now reference time
 * @param custom `from`/`to` as `YYYY-MM-DD` for the custom period
 * @returns `from`/`to` in ms; `from` is `-Infinity` for "all"
 */
export function periodRange(period: Period, now: Date, custom: { from?: string; to?: string } = {}): { from: number; to: number } {
  const day = 86_400_000;
  const to = now.getTime();
  if (period === '30d') return { from: to - 30 * day, to };
  if (period === '90d') return { from: to - 90 * day, to };
  if (period === '12m') return { from: to - 365 * day, to };
  if (period === 'custom') {
    const from = custom.from ? new Date(`${custom.from}T00:00:00Z`).getTime() : Number.NEGATIVE_INFINITY;
    const end = custom.to ? new Date(`${custom.to}T23:59:59.999Z`).getTime() : to;
    return { from: Number.isNaN(from) ? Number.NEGATIVE_INFINITY : from, to: Number.isNaN(end) ? to : end };
  }
  return { from: Number.NEGATIVE_INFINITY, to };
}

/** Filters of the results dashboard. */
export interface RunFilter {
  from: number;
  to: number;
  /** `all`, `default`, a variant id or `adhoc`. */
  variant: string;
  /** Project ids; empty = all. */
  projects: readonly string[];
}

/**
 * Applies period, variant and project filters.
 * @param runs flattened runs
 * @param f filters
 */
export function filterRuns(runs: readonly FlatRun[], f: RunFilter): FlatRun[] {
  return runs.filter(
    (r) => r.time >= f.from && r.time <= f.to
      && (f.variant === 'all' || (r.run.variantId ?? DEFAULT_VARIANT_ID) === f.variant)
      && (f.projects.length === 0 || f.projects.includes(r.project.id)),
  );
}

/**
 * Tick positions for a time axis: weekly, bi-weekly, monthly or quarterly depending on the span.
 * @param from start (ms)
 * @param to end (ms)
 * @returns tick times inside the range, and the format to label them
 */
export function timeTicks(from: number, to: number): { ticks: number[]; format: 'day' | 'month' } {
  const day = 86_400_000;
  const span = to - from;
  const out: number[] = [];
  if (span <= 120 * day) {
    const step = (span <= 45 * day ? 7 : 14) * day;
    const start = Math.ceil(from / day) * day;
    for (let t = start; t <= to; t += step) out.push(t);
    return { ticks: out, format: 'day' };
  }
  const quarterly = span > 400 * day;
  const d = new Date(from);
  let year = d.getUTCFullYear();
  let month = d.getUTCMonth();
  for (let guard = 0; guard < 400; guard++) {
    const t = Date.UTC(year, month, 1);
    if (t > to) break;
    if (t >= from && (!quarterly || month % 3 === 0)) out.push(t);
    month++;
    if (month > 11) { month = 0; year++; }
  }
  return { ticks: out, format: 'month' };
}

/**
 * Counts failed results per scored check over several runs; checks that are not scored are left out.
 * @param runs filtered runs
 * @returns check id to failure count, highest first
 */
export function failuresInRuns(runs: readonly FlatRun[]): [string, number][] {
  const counts = failureCounts(runs.map((r) => r.run), true);
  return [...counts].sort((a, b) => b[1] - a[1] || compareRuleIds(a[0], b[0]));
}

/**
 * JSON text with object keys sorted, so two configs with the same content but a different key order compare equal.
 * @param value JSON-compatible value
 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * Turns the slim results of a run file back into full results, with titles and descriptions from `rules.json`.
 * @param detail run file content
 * @param rules rule texts; a rule that no longer exists shows its id
 */
export function hydrateResults(detail: RunDetail, rules?: Record<string, { title: string; description: string }>): RuleResult[] {
  return detail.results.map((r) => ({
    id: r.id, prio: r.prio, result: r.result, title: rules?.[r.id]?.title ?? r.id, description: rules?.[r.id]?.description ?? '',
    ...(r.error ? { error: r.error } : {}), ...(r.reason ? { reason: r.reason } : {}),
  }));
}

/**
 * The variant a project would reuse for its next test: the variant of its latest run, unless that run was an ad hoc
 * selection (there is no saved variant to reuse) or the variant was deleted since; then the built-in default
 * variant. A project that was never tested also uses the default variant.
 * @param lastVariantId variant id of the project's latest run, `undefined` if it was never tested
 * @param knownVariantIds ids of variants that still exist; `undefined` if that could not be determined, in which
 * case a stored variant id is trusted without checking it still exists
 */
export function effectiveVariantId(lastVariantId: string | undefined, knownVariantIds: ReadonlySet<string> | undefined): string {
  const reusable = lastVariantId !== undefined && lastVariantId !== ADHOC_VARIANT_ID && (knownVariantIds === undefined || knownVariantIds.has(lastVariantId));
  return reusable ? lastVariantId! : DEFAULT_VARIANT_ID;
}

/**
 * Groups projects for a "Test All" run by the variant each of them would reuse (see {@link effectiveVariantId}).
 * @param projects projects with the variant id of their latest run (`undefined` if never tested)
 * @param knownVariantIds ids of variants that still exist; `undefined` if that could not be determined
 * @returns project ids grouped by the variant id to evaluate them with, in first-seen order
 */
export function groupProjectsByVariant(
  projects: readonly { id: string; variantId?: string }[],
  knownVariantIds: ReadonlySet<string> | undefined,
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const p of projects) {
    const variantId = effectiveVariantId(p.variantId, knownVariantIds);
    const ids = groups.get(variantId);
    if (ids) ids.push(p.id);
    else groups.set(variantId, [p.id]);
  }
  return groups;
}

/** A project (by id) or tag (by name) that is open as a tab next to the main navigation. */
export interface OpenTab {
  kind: 'project' | 'tag';
  id: string;
}
const isSameTab = (a: OpenTab, b: OpenTab): boolean => a.kind === b.kind && a.id === b.id;

/**
 * Adds a tab to the open project and tag tabs (always at the end, no duplicates).
 * @param tabs open tabs
 * @param tab tab to open
 * @returns the new list (the same instance if the tab is already open)
 */
export function openTabIn(tabs: readonly OpenTab[], tab: OpenTab): readonly OpenTab[] {
  return tabs.some((x) => isSameTab(x, tab)) ? tabs : [...tabs, tab];
}

/**
 * Removes a tab from the open project and tag tabs.
 * @param tabs open tabs
 * @param tab tab to close
 * @returns the new list
 */
export function closeTabIn(tabs: readonly OpenTab[], tab: OpenTab): readonly OpenTab[] {
  return tabs.filter((x) => !isSameTab(x, tab));
}

/**
 * The route of the row in a `row-click` event of a `ui5-table`.
 * @param event the event; its `detail.row` is the clicked row element
 * @returns the row's `data-to`, or `undefined` if there is none
 */
export function rowTarget(event: Event): string | undefined {
  return (event as CustomEvent<{ row?: { dataset?: DOMStringMap } } | undefined>).detail?.row?.dataset?.to;
}

/**
 * Adds a value to a selection, or removes it if it is already selected.
 * @param selected selected values (not modified)
 * @param value value to switch
 */
export function toggled<T>(selected: readonly T[], value: T): T[] {
  return selected.includes(value) ? selected.filter((x) => x !== value) : [...selected, value];
}

/**
 * The selection a filter stores, where an empty one means "all": selecting every entry is the same as selecting none,
 * so that entries added later are included.
 * @param selected selected ids
 * @param all ids of all entries; others are dropped
 */
export function appliedSelection(selected: readonly string[], all: readonly string[]): string[] {
  const known = all.filter((id) => selected.includes(id));
  return known.length === all.length ? [] : known;
}

/**
 * SVG path of one donut segment around the center (50, 50), clockwise from the top. It is drawn in two halves, because
 * a single arc cannot describe a full circle.
 * @param from start as a share of the circle, 0-1
 * @param to end as a share of the circle, 0-1
 * @param radius radius of the ring
 */
export function donutArc(from: number, to: number, radius: number): string {
  const point = (share: number): string => {
    const angle = 2 * Math.PI * share;
    return `${(50 + radius * Math.sin(angle)).toFixed(3)} ${(50 - radius * Math.cos(angle)).toFixed(3)}`;
  };
  const arc = (end: number): string => `A${radius} ${radius} 0 0 1 ${point(end)}`;
  return `M${point(from)} ${arc((from + to) / 2)} ${arc(to)}`;
}

/** Filter of the projects table; empty strings and an empty list mean "all". A project needs one of the statuses. */
export interface ProjectFilter { query: string; statuses: readonly Status[]; type: string; /** Tag; empty for all projects. */ tag?: string }

/**
 * The projects matching the search text (name, `owner/repo` or a tag), statuses, project type and tag.
 * @param projects projects to filter (not modified)
 * @param filter filter settings
 */
export function filterProjects<T extends Pick<IndexProject, 'name' | 'owner' | 'repo' | 'status' | 'type' | 'tags'>>(projects: readonly T[], filter: ProjectFilter): T[] {
  const query = filter.query.toLowerCase();
  return projects.filter(
    (p) => (!filter.statuses.length || filter.statuses.includes(p.status)) && (!filter.type || p.type === filter.type) && (!filter.tag || hasTag(p, filter.tag))
      && `${p.name} ${p.owner}/${p.repo} ${(p.tags ?? []).join(' ')}`.toLowerCase().includes(query),
  );
}

/** Lower case without accents, so "licenca" finds "Licença". */
const searchable = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The rules matching a search text. All words must occur in the id or the texts of a rule, in any order and ignoring
 * case and accents. The number of a rule (`5`, `#5`, `rule5`, `Regel 5`) finds only this rule, not `rule50`; a number
 * that no rule has is searched as text.
 * @param rules rules to filter (not modified)
 * @param query search text; empty for all rules
 */
export function searchRules<T extends { id: string; texts: readonly string[] }>(rules: readonly T[], query: string): T[] {
  const ids = new Set(rules.map((r) => r.id));
  const terms = searchable(query).replace(/\b(?:rule|regel|regra)\s+(?=#?\d)/g, '').split(/\s+/).filter(Boolean).map((text) => {
    const number = /^(?:#|rule|regel|regra)?(\d+)$/.exec(text)?.[1];
    const id = number === undefined ? undefined : `rule${Number(number)}`;
    return { text, id: id !== undefined && ids.has(id) ? id : undefined };
  });
  return rules.filter((r) => {
    const all = searchable([r.id, ...r.texts].join(' '));
    return terms.every((term) => (term.id === undefined ? all.includes(term.text) : r.id === term.id));
  });
}

/**
 * The rules that apply to a project type, as the Test Suite shows them per type (ADR-013).
 * @param rules rules by id, e.g. from `rules.json`
 * @param type project type; empty or missing for all rules
 * @returns the rules of the type, or all rules
 */
export function rulesOfType<T extends { projectTypes?: readonly ProjectType[] }>(rules: Record<string, T>, type?: ProjectType | ''): Record<string, T> {
  if (!type) return rules;
  return Object.fromEntries(Object.entries(rules).filter(([, r]) => appliesToProjectType(r, type)));
}

/**
 * Number of enabled rules per priority. Disabled rules are not run, so they do not count.
 * @param rules rules by id
 */
export function prioCounts(rules: Record<string, { prio: Prio; enabled: boolean }>): Record<Prio, number> {
  const counts: Record<Prio, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const r of Object.values(rules)) if (r.enabled) counts[r.prio]++;
  return counts;
}

/**
 * The rules of a settings map that apply to a project type. Variant settings carry no `projectTypes`, so they are
 * looked up in the rule information.
 * @param settings rule settings by id
 * @param info rule information from `rules.json`
 * @param type type of the project, if known
 */
export function rulesForType<T>(settings: Record<string, T>, info: Record<string, { projectTypes?: ProjectType[] }> | undefined, type: ProjectType | undefined): Record<string, T> {
  return Object.fromEntries(Object.entries(settings).filter(([id]) => appliesToProjectType(info?.[id] ?? {}, type)));
}

/** Sortable columns of the projects table. */
export type ProjectSortKey = 'name' | 'status' | 'score' | 'results' | 'last';
/** Current sort of the projects table. */
export interface ProjectSort { key: ProjectSortKey; dir: 'asc' | 'desc' }
/** Default sort: newest test run first (then alphabetical, see {@link sortProjects}). */
export const DEFAULT_PROJECT_SORT: ProjectSort = { key: 'last', dir: 'desc' };

/** Direction of the first click on a column: names and status ascending, scores, counts and dates best/newest first. */
const FIRST_DIR: Record<ProjectSortKey, ProjectSort['dir']> = { name: 'asc', status: 'asc', score: 'desc', results: 'desc', last: 'desc' };

/**
 * Sort state after a click on a column header: a new column starts in its natural direction, the active one flips.
 * @param current the current sort
 * @param key the clicked column
 */
export function nextProjectSort(current: ProjectSort, key: ProjectSortKey): ProjectSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: FIRST_DIR[key] };
}

/**
 * Sorts projects for the table. Projects that were never tested count as the lowest value of a column (oldest date,
 * no score); ties are broken alphabetically by name.
 * @param projects the projects to sort (not modified)
 * @param sort column and direction
 * @returns a new sorted array
 */
export function sortProjects<T extends Pick<IndexProject, 'name' | 'status' | 'counts' | 'at'>>(projects: readonly T[], sort: ProjectSort): T[] {
  const value = (p: T): number => {
    switch (sort.key) {
      case 'status': return STATUS_ORDER.indexOf(p.status);
      case 'score': return p.counts.score ?? -1;
      case 'results': return p.counts.passed;
      case 'last': return p.at ? Date.parse(p.at) : 0;
      default: return 0;
    }
  };
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...projects].sort((a, b) => {
    if (sort.key === 'name') return sign * a.name.localeCompare(b.name);
    return sign * (value(a) - value(b)) || a.name.localeCompare(b.name);
  });
}

/**
 * The newest run that was made with a variant.
 * @param runs flattened runs, newest first (see {@link flattenRuns})
 * @param variantId the variant; a run without variant belongs to the default one
 * @param projectId only runs of this project, if given
 */
export function lastRunOfVariant(runs: readonly FlatRun[], variantId: string, projectId?: string): FlatRun | undefined {
  return runs.find((r) => (r.run.variantId ?? DEFAULT_VARIANT_ID) === variantId && (projectId === undefined || r.project.id === projectId));
}

/**
 * Ids of the variants that exist.
 * @param variants loaded variants
 * @returns the ids, or `undefined` while the variants could not be loaded
 */
export function knownVariantIds(variants: readonly Pick<VariantInfo, 'id'>[] | undefined): Set<string> | undefined {
  return variants ? new Set(variants.map((v) => v.id)) : undefined;
}

/**
 * Estimated GitHub API requests for the next test of one project, with the checks of the variant it would reuse (see
 * {@link effectiveVariantId}) that apply to its type.
 * @param project the project with the variant of its latest run
 * @param variants loaded variants
 * @param rules rule information from `rules.json`
 * @returns the estimate, or `undefined` for GitLab projects or while the variants are not loaded
 */
export function nextRunApiCost(
  project: Pick<IndexProject, 'platform' | 'variantId' | 'type'>,
  variants: readonly VariantInfo[] | undefined,
  rules: RulesData['rules'] | undefined,
): number | undefined {
  const variantId = effectiveVariantId(project.variantId, knownVariantIds(variants));
  const variant = variants?.find((v) => v.id === variantId);
  return variant ? estimateApiCost(rulesForType(variant.rules, rules, project.type), project.platform)?.total : undefined;
}

/** Key figures of the runs on the results dashboard. */
export interface RunKpis {
  runs: number;
  /** Time of the oldest and newest run (ms), missing without runs. */
  first?: number;
  last?: number;
  /** Projects with at least one run. */
  projects: number;
  /** Share of runs with status green or blue, 0-100. */
  passRate: number;
  /** Average share of passed checks over the runs with results, 0-100. */
  averageScore: number;
  /** Runs with status red. */
  failed: number;
}

/**
 * Computes the key figures of a list of runs.
 * @param list filtered runs in any order
 */
export function runKpis(list: readonly FlatRun[]): RunKpis {
  const scores = list.map((r) => r.run.counts.score).filter((s): s is number => s !== undefined);
  const times = list.map((r) => r.time);
  const passing = list.filter((r) => r.run.status === 'green' || r.run.status === 'blue').length;
  return {
    runs: list.length,
    ...(times.length ? { first: Math.min(...times), last: Math.max(...times) } : {}),
    projects: new Set(list.map((r) => r.project.id)).size,
    passRate: list.length ? Math.round((passing / list.length) * 100) : 0,
    averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    failed: list.filter((r) => r.run.status === 'red').length,
  };
}

/** Selection state of one dependency kind in the import wizard (ADR-007). */
export type KindSelection = 'all' | 'some' | 'none';

/**
 * Whether the projects of one dependency kind are selected.
 * @param projects import candidates
 * @param selected ids of the selected projects
 * @param kind dependency kind
 * @returns `none` also if the kind has no projects
 */
export function kindSelection(projects: readonly Pick<ImportCandidate, 'id' | 'kind'>[], selected: ReadonlySet<string>, kind: DependencyKind): KindSelection {
  const ids = projects.filter((p) => p.kind === kind).map((p) => p.id);
  const n = ids.filter((id) => selected.has(id)).length;
  return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
}

/**
 * Selects or clears all projects of one dependency kind.
 * @param projects import candidates
 * @param selected current selection (not modified)
 * @param kind dependency kind
 * @param on select (`true`) or clear
 * @returns the new selection
 */
export function selectKind(projects: readonly Pick<ImportCandidate, 'id' | 'kind'>[], selected: ReadonlySet<string>, kind: DependencyKind, on: boolean): Set<string> {
  const next = new Set(selected);
  for (const p of projects) {
    if (p.kind !== kind) continue;
    if (on) next.add(p.id);
    else next.delete(p.id);
  }
  return next;
}

/**
 * The tags of the import: the chosen ones that are valid, without duplicates (case ignored), at most
 * {@link MAX_TAGS_PER_PROJECT}.
 * @param candidates tags the user ticked or typed
 * @returns the tags, and whether some were dropped because they are not valid or too many
 */
export function importTags(candidates: readonly string[]): { tags: string[]; dropped: boolean } {
  const tags: string[] = [];
  let dropped = false;
  for (const raw of candidates) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if (!isTag(tag) || tags.length >= MAX_TAGS_PER_PROJECT) dropped = true;
    else if (!tags.some((x) => sameTag(x, tag))) tags.push(tag);
  }
  return { tags, dropped };
}
