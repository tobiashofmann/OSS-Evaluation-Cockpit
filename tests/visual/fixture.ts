// Copyright 2027 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Frozen result data for the visual tests. It does not read `config/` or `data/`, so a new threshold or a new evaluation
 * never changes a screenshot. The files are built with the functions that write the real ones, so the format fits.
 */
import type { HistoryEntry, IndexData, IndexProject, ProjectSummary, RulesData, RunSummary } from '../../src/core/results';
import { countResults, projectId, runIdFor, summarize, toDetail } from '../../src/core/results';
import { computeStatus } from '../../src/core/status';
import type { Config, Platform, RuleResult } from '../../src/core/types';
import type { ProjectType } from '../../src/core/projectTypes';
import type { Variant } from '../../src/core/variants';
import { DEFAULT_VARIANT_ID, DEFAULT_VARIANT_NAME, builtinVariantInfo, countByType, mergeVariant, ruleSettings } from '../../src/core/variants';

/** The time the browser shows during the tests. The Results page counts its period back from it. */
export const NOW = new Date('2026-06-15T12:00:00Z');
const GENERATED_AT = '2026-06-14T06:00:00.000Z';
/** Dates of the runs, newest first. */
const RUN_DATES = ['2026-06-14T06:00:00.000Z', '2026-05-17T06:00:00.000Z', '2026-04-19T06:00:00.000Z'];

const config: Config = {
  scoring: { optionalTolerance: 1, infoTolerance: 1 },
  rules: {
    rule5: rule(1, 'License', { allowed: ['MIT', 'Apache-2.0'] }),
    rule10: rule(1, 'Not archived', {}),
    rule16: rule(1, 'Last update', { maxDays: 365 }),
    rule4: rule(2, 'Contributors', { min: 5 }),
    rule12: rule(2, 'Releases', { min: 1 }),
    rule18: rule(2, 'Security policy', { file: 'SECURITY.md' }),
    rule8: rule(3, 'Stars', { min: 10 }),
    rule34: rule(3, 'Contributing guide', {}),
    rule35: rule(3, 'Code of conduct', {}),
  },
};

/** One rule of the fixture. Title and description in the app come from its own texts. */
function rule(prio: 1 | 2 | 3, title: string, values: Record<string, unknown>): Config['rules'][string] {
  return { enabled: true, prio, title, description: title, complexity: 'low', config: values };
}

interface FixtureProject { name: string; type: ProjectType; platform: Platform; tags?: string[]; failing: string[] }
/** One project per status; the expected status is the key. */
const PROJECTS = {
  green: { name: 'green-library', type: 'component', platform: 'github', tags: ['Portal'], failing: ['rule8'] },
  blue: { name: 'blue-linter', type: 'tooling', platform: 'github', tags: ['Portal', 'Platform Team'], failing: ['rule8', 'rule35'] },
  yellow: { name: 'yellow-plugin', type: 'component', platform: 'gitlab', tags: ['Platform Team'], failing: ['rule4', 'rule12', 'rule35'] },
  red: { name: 'red-archive', type: 'guidance', platform: 'github', failing: ['rule5', 'rule16', 'rule4'] },
} satisfies Record<string, FixtureProject>;
export type FixtureStatus = keyof typeof PROJECTS;

const hostOf = (platform: Platform): string => (platform === 'github' ? 'github.com' : 'gitlab.com');
const OWNER = 'example';

/** Id of the project with the given status, as in the addresses of the app. */
export const idOf = (status: FixtureStatus): string => projectId(hostOf(PROJECTS[status].platform), OWNER, PROJECTS[status].name);
/** Id of the newest run of every project. */
export const LATEST_RUN = runIdFor(RUN_DATES[0]!, DEFAULT_VARIANT_ID, new Set());
/** The saved variant. */
export const VARIANT_ID = 'strict';
/** A tag with two projects. */
export const TAG = 'Portal';

const variant: Variant = { name: 'Strict', description: 'No failed optional checks.', optionalTolerance: 0, infoTolerance: 1, rules: { rule8: { enabled: false } }, projects: [idOf('green')] };

/** All result files by their path below `data/`. */
export function dataFiles(): Map<string, string> {
  const files = new Map<string, string>();
  const put = (path: string, data: unknown): void => void files.set(path, JSON.stringify(data));
  const index: IndexProject[] = [];

  for (const [expected, p] of Object.entries(PROJECTS) as [FixtureStatus, FixtureProject][]) {
    const id = idOf(expected);
    const host = hostOf(p.platform);
    const base = { id, name: p.name, type: p.type, platform: p.platform, host, owner: OWNER, repo: p.name, url: `https://${host}/${OWNER}/${p.name}`, description: `Example with the status ${expected}.` };
    const runs: RunSummary[] = RUN_DATES.map((at, age) => {
      // Every older run failed one more optional check, so the trend is not a flat line.
      const failing = new Set([...p.failing, ...['rule12', 'rule18'].slice(0, age)]);
      const results: RuleResult[] = Object.entries(config.rules).map(([ruleId, r]) => ({ id: ruleId, title: r.title, description: r.description, prio: r.prio, result: !failing.has(ruleId) }));
      const entry: HistoryEntry = { at, status: computeStatus(results, config.scoring), counts: countResults(results), results, variantId: DEFAULT_VARIANT_ID, variantName: DEFAULT_VARIANT_NAME, ...config.scoring };
      const runId = runIdFor(at, DEFAULT_VARIANT_ID, new Set());
      put(`projects/${id}/runs/${runId}.json`, toDetail(entry, runId));
      return summarize(entry, runId);
    });
    const latest = runs[0]!;
    if (latest.status !== expected) throw new Error(`The fixture ${p.name} has the status ${latest.status} instead of ${expected}.`);
    put(`projects/${id}/index.json`, { ...base, runs } satisfies ProjectSummary);
    files.set(`notes/${id}.md`, `## Decision\n\nReviewed by the **architecture team**.`);
    index.push({ ...base, status: latest.status, counts: latest.counts, at: latest.at, variantId: DEFAULT_VARIANT_ID, variantName: DEFAULT_VARIANT_NAME, ...(p.tags ? { tags: p.tags } : {}) });
  }

  const strict = mergeVariant(config, variant);
  put('index.json', { generatedAt: GENERATED_AT, projects: index } satisfies IndexData);
  put('rules.json', { generatedAt: GENERATED_AT, rules: config.rules } satisfies RulesData);
  put('variants.json', { generatedAt: GENERATED_AT, variants: [builtinVariantInfo(config), { ...variant, id: VARIANT_ID, counts: countByType(strict), rules: ruleSettings(strict) }] });
  return files;
}
