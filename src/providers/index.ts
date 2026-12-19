// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { publicUrl } from '../core/hosts';
import { tokenFor } from '../core/tokens';
import type { RepoRef } from '../core/types';
import { GitHubProvider, githubClient } from './github';
import { GitLabProvider, gitlabClient } from './gitlab';
import { withTimeout } from './timeout';
import type { RepoProvider } from './types';

/**
 * Creates the provider for a repository.
 * @param repo repository reference
 * @param baseUrl optional instance URL (`repos.json` -> `baseUrl`)
 * @param env environment with the token variables; each host gets only its own token (ADR-014)
 * @param timeoutMs time limit of one API request
 * @throws ConfigError if `baseUrl` is not a valid `https` URL
 */
export function createProvider(repo: RepoRef, baseUrl?: string, env: Record<string, string | undefined> = process.env, timeoutMs?: number): RepoProvider {
  if (repo.platform === 'github') {
    const base = baseUrl ?? publicUrl('github');
    return new GitHubProvider(repo.owner, repo.repo, githubClient(tokenFor('github', baseUrl, env), base, { timeoutMs }), base, withTimeout(fetch, timeoutMs));
  }
  const base = baseUrl ?? publicUrl('gitlab');
  return new GitLabProvider(repo.owner, repo.repo, gitlabClient(tokenFor('gitlab', baseUrl, env), base, { timeoutMs }), base);
}

export type { RepoProvider } from './types';
