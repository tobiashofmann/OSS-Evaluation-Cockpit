// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { readFile } from 'node:fs/promises';
import { writeFileAtomic } from '../cli/files';
import type { Config } from '../core/types';
import { parseConfigText, validateReposData } from '../core/validate';
import type { RepoEntry } from '../core/validate';

/**
 * Reads and writes `repos.json`. Other top-level keys (such as `$schema`) are preserved; writes are validated and atomic.
 */
export class ReposStore {
  constructor(
    private readonly path: string,
    private readonly config: Config,
  ) {}

  /** Current entries in file order. */
  async list(): Promise<RepoEntry[]> {
    return (await this.load()).repos;
  }

  /**
   * Replaces the entries after validating them against the schema and the config.
   * @param mutate receives a copy of the entries and returns the new list
   * @returns the saved entries
   * @throws ConfigError if the result is not valid
   */
  async update(mutate: (repos: RepoEntry[]) => RepoEntry[]): Promise<RepoEntry[]> {
    const { raw, repos } = await this.load();
    const next = mutate(structuredClone(repos));
    const next_raw = { ...raw, repos: next };
    validateReposData(next_raw, this.config);
    await writeFileAtomic(this.path, `${JSON.stringify(next_raw, null, 2)}\n`);
    return next;
  }

  private async load(): Promise<{ raw: Record<string, unknown>; repos: RepoEntry[] }> {
    const raw = parseConfigText(await readFile(this.path, 'utf8'), this.path) as Record<string, unknown>;
    return { raw, repos: validateReposData(raw, this.config).repos };
  }
}
