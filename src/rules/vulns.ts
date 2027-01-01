// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';
import { npmDocument } from '../providers/npm';
import { osvCounts } from '../providers/osv';
import type { RepoProvider } from '../providers/types';
import type { RuleConfig } from '../core/types';
import type { Ctx } from './util';
import { opt, ruleFetch } from './util';

/** Vulnerability counts per available source. */
export type VulnData = Record<string, { critical: number; high: number }>;

const cache = new WeakMap<RepoProvider, Map<string, Promise<VulnData>>>();

/**
 * Loads vulnerability counts of the configured sources once per repository (shared by rule27 and rule28).
 * A source that is not available (no npm package, no access, no licence tier) is skipped. A failed request is not kept,
 * so the next rule or variant tries again.
 * @param ctx rule context
 * @param config rule config with `sources` (`osv`, `alerts`)
 * @returns counts of the available sources; empty if none is available
 */
export function loadVulns(ctx: Ctx, config: RuleConfig): Promise<VulnData> {
  const sources = opt<string[]>(config, 'sources', ['osv', 'alerts']);
  const key = `${sources.join(',')}|${ctx.repo.npmPackage ?? ''}`;
  let perProvider = cache.get(ctx.provider);
  if (!perProvider) cache.set(ctx.provider, (perProvider = new Map()));
  let hit = perProvider.get(key);
  if (!hit) {
    hit = (async () => {
      const data: VulnData = {};
      const doFetch = ruleFetch(ctx);
      if (sources.includes('osv') && ctx.repo.npmPackage) {
        try {
          const latest = (await npmDocument(ctx.repo.npmPackage, doFetch)).latest;
          if (latest) {
            const c = await osvCounts(ctx.repo.npmPackage, latest, doFetch);
            data.osv = { critical: c.critical, high: c.high };
          }
        } catch (e) {
          if (!(e instanceof HttpError) || e.status === 429 || e.status >= 500) {
            throw new NotDeterminableError(`OSV/npm: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }
      if (sources.includes('alerts')) {
        const alerts = await ctx.provider.getAlertCounts();
        if (alerts) data.alerts = alerts;
      }
      return data;
    })();
    perProvider.set(key, hit);
    const map = perProvider;
    hit.catch(() => map.delete(key));
  }
  return hit;
}
