// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Writes demo data to `data/` so the UI can be developed without API tokens.
 * The index is marked with `sample: true`; the next real `npm run evaluate` replaces the index
 * (run files of the same project are appended to, so run this only in a clean checkout).
 */
import { readFile } from 'node:fs/promises';
import { computeStatus } from '../src/core/status';
import { countResults, projectId } from '../src/core/results';
import type { HistoryEntry, IndexData, ProjectSummary } from '../src/core/results';
import { addRun, writeJson } from '../src/cli/storage';
import type { Config, RuleResult } from '../src/core/types';
import { PUBLIC_HOSTS } from '../src/core/hosts';
import { appliesToProjectType } from '../src/core/projectTypes';
import { DEFAULT_VARIANT_ID, DEFAULT_VARIANT_NAME } from '../src/core/variants';
import type { ProjectType } from '../src/core/projectTypes';
import { buildVariantsData } from '../src/cli/evaluate';

// Safety: never overwrite real results. Demo data may only replace demo data (or an empty folder).
try {
  const existing = JSON.parse(await readFile('data/index.json', 'utf8')) as { sample?: boolean };
  if (!existing.sample && !process.argv.includes('--force')) {
    console.error('data/index.json contains real results. Nothing written. Use "npm run sample-data -- --force" to overwrite it.');
    process.exit(1);
  }
} catch {
  /* no data yet */
}

const config = JSON.parse(await readFile('config/config.json', 'utf8')) as { rules: Record<string, { title: string; description: string; prio: 0 | 1 | 2 | 3; platforms?: string[]; projectTypes?: ProjectType[]; enabled: boolean; config: Record<string, unknown> }> };
const PROJECTS = [
  { name: 'Vue', type: 'component' as const, platform: 'github' as const, owner: 'vuejs', repo: 'core', failing: [] as string[], tags: ['Portal Relaunch'] },
  { name: 'Left Pad Lite', type: 'guidance' as const, platform: 'github' as const, owner: 'acme', repo: 'left-pad-lite', failing: ['rule4', 'rule7', 'rule8', 'rule18', 'rule35'], tags: ['Portal Relaunch', 'Platform Team'] },
  { name: 'Abandoned Lib', type: 'component' as const, platform: 'github' as const, owner: 'someone', repo: 'abandoned-lib', failing: ['rule5', 'rule16', 'rule38', 'rule11', 'rule2', 'rule29'], tags: [] as string[] },
  { name: 'GitLab Runner', type: 'tooling' as const, platform: 'gitlab' as const, owner: 'gitlab-org', repo: 'gitlab-runner', failing: ['rule35'], tags: ['Platform Team'] },
];

/** Deterministic pseudo-random in [0,1). */
function rnd(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function runFor(p: (typeof PROJECTS)[number], weeksAgo: number, seed: number): HistoryEntry {
  const at = new Date(Date.UTC(2026, 9, 28) - weeksAgo * 7 * 86_400_000).toISOString();
  const results: RuleResult[] = Object.entries(config.rules)
    .filter(([, r]) => !r.platforms || r.platforms.includes(p.platform))
    .filter(([, r]) => appliesToProjectType(r, p.type))
    .filter(([id]) => !['rule22', 'rule27', 'rule28'].includes(id))
    .map(([id, r], i) => {
      // Older runs failed a few more rules than the latest one.
      const failing = p.failing.includes(id) || (weeksAgo > 2 && rnd(seed + i) < 0.12 * Math.min(weeksAgo, 5) / 3);
      return { id, title: r.title, description: r.description, prio: r.prio, result: !failing };
    });
  return { at, status: computeStatus(results), counts: countResults(results), results };
}

const index: IndexData = { generatedAt: new Date(Date.UTC(2026, 9, 28)).toISOString(), sample: true, projects: [] };
for (const [n, p] of PROJECTS.entries()) {
  const host = PUBLIC_HOSTS[p.platform];
  const id = projectId(host, p.owner, p.repo);
  const url = `https://${host}/${p.owner}/${p.repo}`;
  let summary: ProjectSummary = { id, name: p.name, type: p.type, platform: p.platform, host, owner: p.owner, repo: p.repo, url, runs: [] };
  for (let weeks = 8; weeks >= 0; weeks--) {
    const entry: HistoryEntry = { ...runFor(p, weeks, n * 100 + weeks), variantId: DEFAULT_VARIANT_ID, variantName: DEFAULT_VARIANT_NAME, infoTolerance: 0 };
    summary = { ...summary, runs: [await addRun('data', summary, entry), ...summary.runs] };
  }
  const latest = summary.runs[0]!;
  index.projects.push({ id, name: p.name, type: p.type, platform: p.platform, host, owner: p.owner, repo: p.repo, url, status: latest.status, counts: latest.counts, at: latest.at, ...(p.tags.length ? { tags: p.tags } : {}) });
}
await writeJson('data/variants.json', buildVariantsData(config as unknown as Config, new Map(), index.generatedAt));
await writeJson('data/rules.json', { generatedAt: index.generatedAt, rules: config.rules });
await writeJson('data/index.json', index);
console.log(`Wrote sample data for ${index.projects.length} projects to data/`);
