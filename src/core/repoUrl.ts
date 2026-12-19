// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Platform } from './types';

/** A parsed repository URL. */
export interface ParsedRepo {
  platform: Platform;
  /** Web URL of the instance, e.g. `https://github.com`. */
  baseUrl: string;
  host: string;
  /** GitHub owner, or GitLab namespace (may contain sub groups). */
  owner: string;
  repo: string;
}

/** Why a URL was rejected: not a URL, a host that is neither GitHub nor GitLab, or no `owner/repo` path. */
export type RepoUrlError = 'invalid' | 'unsupported' | 'incomplete';

/**
 * Parses a GitHub or GitLab repository URL. The scheme may be omitted. `github.*` hosts are GitHub (also Enterprise),
 * `gitlab.*` hosts are GitLab (also self-managed). Trailing `.git`, `/` and GitLab `/-/...` paths are ignored.
 * @param input text typed by the user
 * @returns the parsed repository, or the reason it was rejected
 */
export function parseRepoUrl(input: string): ParsedRepo | { error: RepoUrlError } {
  const text = input.trim();
  if (!text) return { error: 'invalid' };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { error: 'invalid' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: 'invalid' };
  const host = url.host.toLowerCase();
  const platform: Platform | undefined = /^(www\.)?github\./.test(host) ? 'github' : /^(www\.)?gitlab\./.test(host) ? 'gitlab' : undefined;
  if (!platform) return { error: 'unsupported' };
  const dash = url.pathname.indexOf('/-/');
  const path = (dash >= 0 ? url.pathname.slice(0, dash) : url.pathname).split('/').filter(Boolean);
  if (path.length < 2) return { error: 'incomplete' };
  const segments = platform === 'github' ? path.slice(0, 2) : path;
  const repo = segments[segments.length - 1]!.replace(/\.git$/, '');
  const owner = segments.slice(0, -1).join('/');
  if (!/^[A-Za-z0-9._-]+$/.test(repo) || !owner.split('/').every((s) => /^[A-Za-z0-9._-]+$/.test(s))) return { error: 'invalid' };
  const bare = host.replace(/^www\./, '');
  return { platform, baseUrl: `${url.protocol}//${bare}`, host: bare, owner, repo };
}
