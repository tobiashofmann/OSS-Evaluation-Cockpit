// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Removes the generated artifacts of this repository.
 */
import { lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Everything the build, test and report scripts generate, relative to the project directory. The list is explicit on
 * purpose, not derived from `.gitignore`: `.env` (tokens) and `node_modules` are ignored by Git but must stay, as must
 * `data/`, which `npm run evaluate` writes but which is the committed result history (ADR-009).
 */
export const GENERATED_PATHS: readonly string[] = [
  'dist', // npm run build
  'coverage', // npm run test:coverage
  'reports', // JUnit report of the tests, npm run sbom, npm run reports
  '_site', // npm run site
  'docs/.vitepress/dist', // npm run docs:build
  'docs/.vitepress/cache', // cache of VitePress
  'node_modules/.vite', // cache of Vite
  'node_modules/.vitest-cache', // cache of Vitest
];

/** Whether a file or folder exists; a link counts even if its target is missing. */
async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

/**
 * Deletes the generated artifacts.
 * @param root project directory
 * @returns the entries of {@link GENERATED_PATHS} that existed and were removed
 * @throws Error if an existing entry cannot be removed
 */
export async function clean(root: string): Promise<string[]> {
  const removed: string[] = [];
  for (const entry of GENERATED_PATHS) {
    const path = join(root, entry);
    if (!(await exists(path))) continue;
    await rm(path, { recursive: true, force: true });
    removed.push(entry);
  }
  return removed;
}
