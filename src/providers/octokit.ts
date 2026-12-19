// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { Octokit as Core } from '@octokit/core';
import { paginateRest } from '@octokit/plugin-paginate-rest';
import { throttling } from '@octokit/plugin-throttling';
import { HttpError, RequestTimeoutError } from '../core/errors';
import { publicUrl } from '../core/hosts';
import type { Query } from './http';
import { withOriginGuard } from './origin';
import { withTimeout } from './timeout';

/** Octokit with throttling (rate-limit retry) and pagination. */
const Octokit = Core.plugin(throttling, paginateRest);

/** Response of {@link GitHubApi.get}. */
export interface GitHubResponse<T> {
  status: number;
  data: T;
}

/** The GitHub API surface used by `GitHubProvider`. Errors are thrown as {@link HttpError}. */
export interface GitHubApi {
  /** REST base URL, e.g. `https://api.github.com`. */
  readonly baseUrl: string;
  /** GET a REST endpoint. @param path e.g. `/repos/o/r` */
  get<T = unknown>(path: string, query?: Query): Promise<GitHubResponse<T>>;
  /** GET a list endpoint and follow all pages (`per_page=100`). */
  getAll<T>(path: string, query?: Query, maxPages?: number): Promise<T[]>;
  /** Run a GraphQL query. @throws HttpError(403) on GraphQL errors (usually missing token scopes) */
  graphql<T>(query: string, variables: Record<string, unknown>): Promise<T>;
}

/** Options of {@link createGitHubApi}. */
export interface GitHubApiOptions {
  /** `fetch` implementation; injectable for tests. */
  fetch?: typeof fetch;
  /** Time limit of one attempt in ms; waiting for a rate limit does not count. Default `DEFAULT_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** Longest rate-limit wait in seconds that is still waited out. Default 60. */
  maxWaitSeconds?: number;
  /** Retries after a rate limit. Default 3. */
  maxRetries?: number;
  /** Set `false` to turn off client-side throttling (tests). The plugin otherwise spaces Search API calls by 2 s. */
  throttle?: boolean;
}

/**
 * Converts Octokit errors to {@link HttpError}, so rules can tell 404 from 403/429/5xx.
 * @param e error thrown by Octokit
 */
function toHttpError(e: unknown): unknown {
  // Octokit wraps a failed fetch in its own error; the time limit keeps its type and message.
  const cause = (e as { cause?: unknown } | null)?.cause;
  if (cause instanceof RequestTimeoutError) return cause;
  const status = (e as { status?: unknown } | null)?.status;
  if (typeof status === 'number') return new HttpError(status, e instanceof Error ? e.message : undefined);
  return e;
}

/**
 * Creates the Octokit-based GitHub client. The token is optional (60 requests per hour without one).
 * Rate limits are waited out (up to `maxWaitSeconds`, `maxRetries` times) by the throttling plugin.
 * @param token personal access token or `GITHUB_TOKEN`
 * @param webUrl web URL of the instance; GitHub Enterprise Server uses `{webUrl}/api/v3`
 * @param opts injectable fetch and throttling limits
 */
export function createGitHubApi(token: string | undefined, webUrl = publicUrl('github'), opts: GitHubApiOptions = {}): GitHubApi {
  const instance = webUrl.replace(/\/$/, '');
  const baseUrl = instance === publicUrl('github') ? 'https://api.github.com' : `${instance}/api/v3`;
  const maxWait = opts.maxWaitSeconds ?? 60;
  const maxRetries = opts.maxRetries ?? 3;
  const octokit = new Octokit({
    baseUrl,
    auth: token,
    // The guard also covers the next-page links that pagination follows.
    request: { fetch: withOriginGuard(withTimeout(opts.fetch ?? fetch, opts.timeoutMs), baseUrl) },
    userAgent: 'oss-evaluation-cockpit',
    throttle: {
      enabled: opts.throttle !== false,
      onRateLimit: (retryAfter, _options, _octo, retryCount) => retryCount < maxRetries && retryAfter <= maxWait,
      onSecondaryRateLimit: (retryAfter, _options, _octo, retryCount) => retryCount < maxRetries && retryAfter <= maxWait,
    },
  });

  return {
    baseUrl,
    async get<T>(path: string, query: Query = {}): Promise<GitHubResponse<T>> {
      try {
        const res = await octokit.request(`GET ${path}`, { ...query, headers: { 'x-github-api-version': '2022-11-28' } });
        return { status: res.status, data: res.data as T };
      } catch (e) {
        throw toHttpError(e);
      }
    },
    async getAll<T>(path: string, query: Query = {}, maxPages = 100): Promise<T[]> {
      const all: T[] = [];
      let page = 0;
      try {
        for await (const res of octokit.paginate.iterator(`GET ${path}`, { per_page: 100, ...query })) {
          all.push(...(res.data as T[]));
          if (++page >= maxPages) break;
        }
      } catch (e) {
        throw toHttpError(e);
      }
      return all;
    },
    async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      try {
        return (await octokit.graphql(query, variables)) as T;
      } catch (e) {
        const mapped = toHttpError(e);
        if (mapped instanceof RequestTimeoutError) throw mapped;
        const err = e as { status?: number; message?: string; name?: string };
        // GraphQL reports problems (missing scopes, unknown fields) in the body, usually with HTTP 200.
        throw typeof err.status === 'number' ? new HttpError(err.status, err.message) : new HttpError(403, `GraphQL: ${err.message ?? 'failed'}`);
      }
    },
  };
}
