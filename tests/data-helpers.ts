// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { HistoryEntry, ProjectSummary, RunDetail } from '../src/core/results';

/** Reads a JSON file. */
export async function readJsonFile<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T;
}

/** Project summary of the new layout (`data/projects/<id>/index.json`). */
export const readSummaryFile = (outDir: string, id: string): Promise<ProjectSummary> => readJsonFile(join(outDir, 'projects', id, 'index.json'));

/** One run file (`data/projects/<id>/runs/<runId>.json`). */
export const readRunFile = (outDir: string, id: string, runId: string): Promise<RunDetail> => readJsonFile(join(outDir, 'projects', id, 'runs', `${runId}.json`));

/**
 * Summary plus the history with the stored results merged in (newest first), for assertions that look at whole runs.
 * Results have no titles, because run files do not store them.
 */
export async function readProjectFull(outDir: string, id: string): Promise<ProjectSummary & { history: (HistoryEntry & { id: string })[] }> {
  const summary = await readSummaryFile(outDir, id);
  const history = await Promise.all(
    summary.runs.map(async (run) => {
      const detail = await readRunFile(outDir, id, run.id);
      const rest: Omit<typeof run, 'failed'> & { failed?: unknown } = { ...run };
      delete rest.failed;
      return { ...rest, results: detail.results.map((r) => ({ ...r, title: '', description: '' })), ...(detail.settings ? { settings: detail.settings } : {}) };
    }),
  );
  return { ...summary, history };
}
