// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { DataError } from '../core/errors';
import { RUN_ID_PATTERN, legacyToNew, runIdFor, summarize, toDetail } from '../core/results';
import type { HistoryEntry, ProjectData, ProjectSummary, RunDetail, RunSummary } from '../core/results';
import { writeFileAtomic } from './files';

/** Folder of a project: `<outDir>/projects/<id>/`. */
export const projectDir = (outDir: string, id: string): string => resolve(outDir, 'projects', id);
const summaryPath = (outDir: string, id: string): string => join(projectDir(outDir, id), 'index.json');
const runPath = (outDir: string, id: string, runId: string): string => join(projectDir(outDir, id), 'runs', `${runId}.json`);
const legacyPath = (outDir: string, id: string): string => resolve(outDir, 'projects', `${id}.json`);

const isPrimitive = (v: unknown): boolean => v === null || typeof v !== 'object';

/**
 * JSON text with 2-space indentation, but small flat objects (such as one result or one counter) on a single line.
 * This keeps run files and summaries short and makes Git diffs easy to read.
 * @param value JSON-compatible value
 * @param indent current indentation (used for recursion)
 */
export function formatJson(value: unknown, indent = ''): string {
  if (isPrimitive(value)) return JSON.stringify(value) ?? 'null';
  const inner = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return `[\n${value.map((v) => `${inner}${formatJson(v, inner)}`).join(',\n')}\n${indent}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '{}';
  if (entries.every(([, v]) => isPrimitive(v))) {
    const flat = `{ ${entries.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`;
    if (flat.length <= 100) return flat;
  }
  return `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${formatJson(v, inner)}`).join(',\n')}\n${indent}}`;
}

/**
 * Writes JSON atomically (temp file, then rename), creating folders as needed.
 * @param path target file
 * @param data JSON-compatible value
 */
export async function writeJson(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFileAtomic(path, `${formatJson(data)}\n`);
}

/**
 * Reads a result file.
 * @returns the content, or `undefined` if the file does not exist
 * @throws DataError if the file is not valid JSON
 * @throws Error if the file exists but cannot be read
 */
async function readJson<T>(path: string): Promise<T | undefined> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    throw new DataError(path, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Converts a legacy project file (all runs in one array) to the new layout and removes the old file.
 * @param outDir data folder
 * @param id project id
 * @returns `true` if a legacy file was converted
 * @throws DataError if the legacy file is damaged
 */
export async function migrateProject(outDir: string, id: string): Promise<boolean> {
  const legacy = await readJson<ProjectData>(legacyPath(outDir, id));
  if (legacy === undefined) return false;
  if (!Array.isArray(legacy?.history)) throw new DataError(legacyPath(outDir, id), 'it has no list "history"');
  const { summary, details } = legacyToNew(legacy);
  for (const [runId, detail] of details) await writeJson(runPath(outDir, id, runId), detail);
  await writeJson(summaryPath(outDir, id), summary);
  await rm(legacyPath(outDir, id), { force: true });
  return true;
}

/**
 * Reads the summary of a project. A legacy file is migrated first.
 * @returns the summary, or `undefined` if the project has no result files
 * @throws DataError if the summary is damaged
 */
export async function readSummary(outDir: string, id: string): Promise<ProjectSummary | undefined> {
  const current = await readJson<ProjectSummary>(summaryPath(outDir, id));
  if (current !== undefined) {
    if (!Array.isArray(current?.runs)) throw new DataError(summaryPath(outDir, id), 'it has no list "runs"');
    return current;
  }
  return (await migrateProject(outDir, id)) ? readJson<ProjectSummary>(summaryPath(outDir, id)) : undefined;
}

/** Writes the summary of a project. */
export const writeSummary = (outDir: string, summary: ProjectSummary): Promise<void> => writeJson(summaryPath(outDir, summary.id), summary);

/**
 * Reads the details of one run.
 * @returns the run file content, or `undefined` if it does not exist or the id is invalid
 */
export async function readRun(outDir: string, id: string, runId: string): Promise<RunDetail | undefined> {
  if (!RUN_ID_PATTERN.test(runId)) return undefined;
  return readJson<RunDetail>(runPath(outDir, id, runId));
}

/**
 * Stores a new run: its own file first, then the summary line (newest first). If `maxRuns` is set, older runs are
 * deleted.
 * @param outDir data folder
 * @param summary current summary of the project (with fresh name, URL and description)
 * @param entry result of the evaluation
 * @param maxRuns optional retention limit
 * @returns the summary line of the new run
 */
export async function addRun(outDir: string, summary: ProjectSummary, entry: HistoryEntry, maxRuns?: number): Promise<RunSummary> {
  const runId = runIdFor(entry.at, entry.variantId, new Set(summary.runs.map((r) => r.id)));
  await writeJson(runPath(outDir, summary.id, runId), toDetail(entry, runId));
  const line = summarize(entry, runId);
  let runs = [line, ...summary.runs];
  if (maxRuns !== undefined && runs.length > maxRuns) {
    for (const old of runs.slice(maxRuns)) await rm(runPath(outDir, summary.id, old.id), { force: true });
    runs = runs.slice(0, maxRuns);
  }
  await writeSummary(outDir, { ...summary, runs });
  return line;
}

/**
 * Deletes one run (file and summary line).
 * @returns `true` if the run existed
 */
export async function deleteRun(outDir: string, id: string, runId: string): Promise<boolean> {
  const summary = await readSummary(outDir, id);
  if (!summary || !RUN_ID_PATTERN.test(runId) || !summary.runs.some((r) => r.id === runId)) return false;
  await writeSummary(outDir, { ...summary, runs: summary.runs.filter((r) => r.id !== runId) });
  await rm(runPath(outDir, id, runId), { force: true });
  return true;
}

/** Removes all result files of a project (folder and legacy file). */
export async function removeProject(outDir: string, id: string): Promise<void> {
  await rm(projectDir(outDir, id), { recursive: true, force: true });
  await rm(legacyPath(outDir, id), { force: true });
}

/**
 * Ids of all projects that still have a legacy file.
 * @param outDir data folder
 */
export async function legacyProjectIds(outDir: string): Promise<string[]> {
  try {
    return (await readdir(resolve(outDir, 'projects'))).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
  } catch {
    return [];
  }
}

/**
 * Relabels a run (summary line and run file): used when the settings of an ad hoc run are saved as a variant.
 * The stored ad hoc overrides are dropped because the variant file now holds them.
 * @returns `true` if the run was found
 */
export async function relabelRun(outDir: string, id: string, runId: string, variantId: string, variantName: string): Promise<boolean> {
  const summary = await readSummary(outDir, id);
  const line = summary?.runs.find((r) => r.id === runId);
  if (!summary || !line) return false;
  line.variantId = variantId;
  line.variantName = variantName;
  await writeSummary(outDir, summary);
  const detail = await readRun(outDir, id, runId);
  if (detail) {
    delete detail.settings;
    await writeJson(runPath(outDir, id, runId), detail);
  }
  return true;
}
