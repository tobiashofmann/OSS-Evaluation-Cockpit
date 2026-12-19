// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError } from '../core/errors';

/** Subset of the full npm registry document used by the rules. */
export interface NpmPackument {
  repositoryUrl?: string;
  /** Version of the dist-tag `latest`. */
  latest?: string;
  /** License of the latest version (SPDX expression as published). */
  license?: string;
  /** Publication time (ISO) of the latest version. */
  latestPublishedAt?: string;
  /** Deprecation message of the latest version. */
  deprecated?: string;
  /** Every published version that still exists, with its publication time (ISO) from `time`. */
  versionDates: { version: string; publishedAt: string; prerelease: boolean }[];
}

/** The license text of a manifest: a string, or the `type` of the old object form. */
function licenseOf(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  const type = (value as { type?: unknown } | null)?.type;
  return typeof type === 'string' && type.trim() ? type.trim() : undefined;
}

async function getJson(doFetch: typeof fetch, url: string): Promise<unknown> {
  const res = await doFetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status} for ${url}`);
  return res.json();
}

/**
 * Downloads of a package in a period from the npm downloads API (no auth).
 * @param pkg package name (scoped names allowed)
 * @param period `last-year`, `last-month` or `last-week`
 * @param doFetch fetch implementation
 * @returns raw `downloads` value (callers must check the type)
 * @throws HttpError for non-2xx responses (404: package unknown)
 */
export async function npmDownloads(pkg: string, period: string, doFetch: typeof fetch = fetch): Promise<unknown> {
  const data = (await getJson(doFetch, `https://api.npmjs.org/downloads/point/${period}/${pkg}`)) as { downloads?: unknown };
  return data.downloads;
}

/**
 * Reads repository URL, latest version, its license, publication time and deprecation from the npm registry.
 * @param pkg package name
 * @param doFetch fetch implementation
 * @throws HttpError for non-2xx responses
 */
export async function npmPackument(pkg: string, doFetch: typeof fetch = fetch): Promise<NpmPackument> {
  const data = (await getJson(doFetch, `https://registry.npmjs.org/${encodeURIComponent(pkg)}`)) as {
    repository?: string | { url?: string };
    license?: unknown;
    'dist-tags'?: { latest?: string };
    time?: Record<string, string>;
    versions?: Record<string, { license?: unknown; deprecated?: unknown }>;
  };
  const repo = data.repository;
  const latest = data['dist-tags']?.latest;
  const version = latest ? data.versions?.[latest] : undefined;
  return {
    repositoryUrl: typeof repo === 'string' ? repo : repo?.url,
    latest,
    license: licenseOf(version?.license) ?? licenseOf(data.license),
    latestPublishedAt: latest ? data.time?.[latest] : undefined,
    deprecated: typeof version?.deprecated === 'string' && version.deprecated !== '' ? version.deprecated : undefined,
    versionDates: Object.entries(data.time ?? {})
      .filter(([v, at]) => v !== 'created' && v !== 'modified' && data.versions?.[v] !== undefined && typeof at === 'string')
      .map(([v, at]) => ({ version: v, publishedAt: at, prerelease: v.includes('-') })),
  };
}

/**
 * Reduces a repository URL (`git+https://host/o/r.git`, `git@host:o/r.git`, `github:o/r`) to `host/owner/repo`.
 * @param url URL from a package manifest
 * @returns lower-case `host/path`, or `undefined` if not recognizable
 */
export function normalizeRepoUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let u = url.trim().replace(/^git\+/, '');
  const shorthand = u.match(/^(github|gitlab):(.+)$/);
  if (shorthand) u = `https://${shorthand[1]}.com/${shorthand[2]}`;
  u = u.replace(/^git@([^:]+):/, 'https://$1/').replace(/^ssh:\/\/git@/, 'https://').replace(/^git:\/\//, 'https://');
  try {
    const p = new URL(u);
    return `${p.host}${p.pathname}`.replace(/\.git$/, '').replace(/\/$/, '').toLowerCase();
  } catch {
    return undefined;
  }
}

/** Subset of the npm registry document used for dependency rules. */
export interface NpmDocument {
  latest?: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

/**
 * Reads the latest version and its dependencies from the npm registry (compact document).
 * @param pkg package name
 * @param doFetch fetch implementation
 * @throws HttpError for non-2xx responses (404: unknown package)
 */
export async function npmDocument(pkg: string, doFetch: typeof fetch = fetch): Promise<NpmDocument> {
  const res = await doFetch(`https://registry.npmjs.org/${encodeURIComponent(pkg)}`, {
    headers: { accept: 'application/vnd.npm.install-v1+json, application/json' },
  });
  if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status} for npm package ${pkg}`);
  const doc = (await res.json()) as {
    'dist-tags'?: { latest?: string };
    versions?: Record<string, { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>;
  };
  const latest = doc['dist-tags']?.latest;
  const v = latest ? doc.versions?.[latest] : undefined;
  return { latest, dependencies: v?.dependencies ?? {}, devDependencies: v?.devDependencies ?? {} };
}
