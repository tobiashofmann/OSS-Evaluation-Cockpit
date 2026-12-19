// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError } from '../core/errors';

const AV: Record<string, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
const AC: Record<string, number> = { L: 0.77, H: 0.44 };
const UI: Record<string, number> = { N: 0.85, R: 0.62 };
const CIA: Record<string, number> = { H: 0.56, L: 0.22, N: 0 };

function roundUp(x: number): number {
  const i = Math.round(x * 100000);
  return i % 10000 === 0 ? i / 100000 : (Math.floor(i / 10000) + 1) / 10;
}

/**
 * Computes the CVSS v3.x base score from a vector string.
 * @param vector e.g. `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H`
 * @returns the base score 0-10, or `undefined` if the vector is not a valid v3 vector
 */
export function cvss3Score(vector: string): number | undefined {
  if (!/^CVSS:3\.[01]\//.test(vector)) return undefined;
  const m = Object.fromEntries(vector.split('/').slice(1).map((p) => p.split(':') as [string, string]));
  const changed = m.S === 'C';
  const pr = m.PR === 'N' ? 0.85 : m.PR === 'L' ? (changed ? 0.68 : 0.62) : m.PR === 'H' ? (changed ? 0.5 : 0.27) : undefined;
  const av = AV[m.AV ?? ''];
  const ac = AC[m.AC ?? ''];
  const ui = UI[m.UI ?? ''];
  const c = CIA[m.C ?? ''];
  const i = CIA[m.I ?? ''];
  const a = CIA[m.A ?? ''];
  if ([pr, av, ac, ui, c, i, a].some((v) => v === undefined) || (m.S !== 'U' && m.S !== 'C')) return undefined;
  const iss = 1 - (1 - c!) * (1 - i!) * (1 - a!);
  const impact = changed ? 7.52 * (iss - 0.029) - 3.25 * (iss - 0.02) ** 15 : 6.42 * iss;
  if (impact <= 0) return 0;
  const exploit = 8.22 * av! * ac! * pr! * ui!;
  return roundUp(Math.min(changed ? 1.08 * (impact + exploit) : impact + exploit, 10));
}

/** Vulnerability counts per severity class. */
export interface VulnCounts {
  critical: number;
  high: number;
  /** Entries without a usable rating (ignored). */
  unrated: number;
}

interface OsvVuln {
  withdrawn?: string;
  severity?: { type: string; score: string }[];
  database_specific?: { severity?: string };
}

/**
 * Classifies OSV entries: critical is CVSS >= 9.0, high is 7.0-8.9. The score is computed from the CVSS v3 vector,
 * with `database_specific.severity` as fallback. Withdrawn entries are ignored.
 * @param vulns entries of an OSV query response
 */
export function countSeverities(vulns: OsvVuln[]): VulnCounts {
  const counts: VulnCounts = { critical: 0, high: 0, unrated: 0 };
  for (const v of vulns) {
    if (v.withdrawn) continue;
    const vector = v.severity?.find((s) => s.type === 'CVSS_V3')?.score;
    const score = vector ? cvss3Score(vector) : undefined;
    if (score !== undefined) {
      if (score >= 9) counts.critical++;
      else if (score >= 7) counts.high++;
    } else {
      const label = v.database_specific?.severity?.toUpperCase();
      if (label === 'CRITICAL') counts.critical++;
      else if (label === 'HIGH') counts.high++;
      else if (!label) counts.unrated++;
    }
  }
  return counts;
}

/**
 * Queries OSV for the vulnerabilities of an npm release.
 * @param pkg npm package name
 * @param version release version
 * @param doFetch fetch implementation
 * @throws HttpError for non-2xx responses
 */
export async function osvCounts(pkg: string, version: string, doFetch: typeof fetch = fetch): Promise<VulnCounts> {
  const res = await doFetch('https://api.osv.dev/v1/query', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ package: { name: pkg, ecosystem: 'npm' }, version }),
  });
  if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status} from OSV`);
  const data = (await res.json()) as { vulns?: OsvVuln[] };
  return countSeverities(data.vulns ?? []);
}

/**
 * Reads the OpenSSF Scorecard of a repository.
 * @param host repository host, e.g. `github.com`
 * @param owner owner or namespace
 * @param repo repository name
 * @param doFetch fetch implementation
 * @returns score and date, or `null` if the project is not in the data set (404)
 * @throws HttpError for other non-2xx responses
 */
export async function scorecard(host: string, owner: string, repo: string, doFetch: typeof fetch = fetch): Promise<{ score: unknown; date?: string } | null> {
  const res = await doFetch(`https://api.securityscorecards.dev/projects/${host}/${owner}/${repo}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new HttpError(res.status, `HTTP ${res.status} from Scorecard`);
  const data = (await res.json()) as { score?: unknown; date?: string };
  return { score: data.score, date: data.date };
}
