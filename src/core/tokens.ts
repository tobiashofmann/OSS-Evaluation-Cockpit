// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Which token goes to which host (ADR-014): a token is bound to one host. `token` is only sent to github.com and
 * `gitlab_token` only to gitlab.com; every other host needs its own variable. There is no fallback.
 */
import { ConfigError } from './errors';
import { PUBLIC_HOSTS } from './hosts';
import type { Platform } from './types';

/** Token variables of the public hosts; only these can come from the macOS Keychain. */
export const PUBLIC_TOKEN_VARIABLES = ['token', 'gitlab_token'] as const;

const PREFIX: Record<Platform, (typeof PUBLIC_TOKEN_VARIABLES)[number]> = { github: 'token', gitlab: 'gitlab_token' };
/** A part of a host name between dots: letters, digits and inner hyphens. */
const LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * Writes a host as part of a variable name so that two hosts never share a name: a dot becomes `_`, a hyphen `__`
 * and a port is appended after `___`. With only one replacement, `github.example.com` and the foreign domain
 * `github-example.com` would get the same token.
 * @param url instance URL
 * @throws ConfigError if the host cannot be written unambiguously (IP v6, underscores, empty parts)
 */
function hostSuffix(url: URL): string {
  const labels = url.hostname.split('.');
  if (!labels.every((label) => LABEL.test(label))) throw new ConfigError([`No token variable can be named for the host "${url.host}"; use a host name of letters, digits, hyphens and dots`]);
  return `${labels.map((label) => label.replaceAll('-', '__')).join('_')}${url.port ? `___${url.port}` : ''}`;
}

/**
 * The environment variable that holds the token of a repository's host.
 * @param platform platform of the repository
 * @param baseUrl instance URL (`repos.json` -> `baseUrl`); the public host of the platform if omitted
 * @returns `token` / `gitlab_token` for the public hosts, else e.g. `token__github_example_com`
 * @throws ConfigError if the URL is not a valid `https` URL
 */
export function tokenVariable(platform: Platform, baseUrl?: string): string {
  if (baseUrl === undefined) return PREFIX[platform];
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ConfigError([`Invalid baseUrl "${baseUrl}"`]);
  }
  if (url.protocol !== 'https:') throw new ConfigError([`baseUrl must start with https://, got "${baseUrl}"`]);
  return url.host === PUBLIC_HOSTS[platform] ? PREFIX[platform] : `${PREFIX[platform]}__${hostSuffix(url)}`;
}

/**
 * The token for a repository's host, never the token of another host.
 * @param platform platform of the repository
 * @param baseUrl instance URL, if not the public host
 * @param env environment variables
 */
export function tokenFor(platform: Platform, baseUrl: string | undefined, env: Record<string, string | undefined>): string | undefined {
  return env[tokenVariable(platform, baseUrl)] || undefined;
}
