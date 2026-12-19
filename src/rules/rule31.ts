// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { loadPackument } from './npmPackage';
import type { Ctx } from './util';
import { daysBefore, now, opt } from './util';

/**
 * Counts the npm versions published since the date. An unknown package (404) counts as none.
 * @throws NotDeterminableError for other npm errors
 */
async function npmCount(ctx: Ctx, pkg: string, since: Date, includePre: boolean): Promise<number> {
  try {
    const doc = await loadPackument(ctx, pkg);
    return doc.versionDates.filter((v) => (includePre || !v.prerelease) && new Date(v.publishedAt) >= since).length;
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status === 404) return 0;
      throw new NotDeterminableError(`npm: ${e.message}`);
    }
    throw e;
  }
}

/**
 * rule31: at least `minReleases` releases were published in the last `windowDays` (by publication date). With
 * `includeNpmVersions` (default on) and an npm package, versions published to npm count as well; the larger of the
 * two counts decides, because many projects publish only to npm and the same version must not count twice.
 * Only the newest releases are read: a miss is not determinable if the window may reach further back.
 */
export const rule31: Rule<RepoProvider> = {
  id: 'rule31',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const since = daysBefore(now(ctx), opt(config, 'windowDays', 365));
    const includePre = opt(config, 'includePrereleases', false);
    const min = opt(config, 'minReleases', 2);
    const releases = await ctx.provider.listReleases();
    const recent = releases.filter((r) => (includePre || !r.prerelease) && r.publishedAt && new Date(r.publishedAt) >= since);
    if (recent.length >= min) return true;
    const pkg = ctx.repo.npmPackage;
    if (pkg && opt(config, 'includeNpmVersions', true) && (await npmCount(ctx, pkg, since, includePre)) >= min) return true;
    const oldest = releases.at(-1)?.publishedAt;
    if ((await ctx.provider.releasesCapped()) && (!oldest || new Date(oldest) >= since)) {
      throw new NotDeterminableError(`Only ${recent.length} of ${min} releases in the window among the newest ones; older ones were not read`);
    }
    return false;
  },
};
