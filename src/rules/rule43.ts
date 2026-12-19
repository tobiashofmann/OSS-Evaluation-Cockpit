// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { hasPackageOrFails, loadPackument, npmOr404 } from './npmPackage';
import { daysBefore, now, opt, parseDate } from './util';

/** rule43: the latest version of the npm package is not deprecated and was published within `maxAgeDays`. */
export const rule43: Rule<RepoProvider> = {
  id: 'rule43',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return hasPackageOrFails(ctx, config, 'skip');
  },
  async run(ctx, config) {
    const pkg = ctx.repo.npmPackage;
    if (!pkg) return false;
    return npmOr404(async () => {
      const doc = await loadPackument(ctx, pkg);
      if (doc.deprecated !== undefined) return false;
      return parseDate(doc.latestPublishedAt, 'time.latest') >= daysBefore(now(ctx), opt(config, 'maxAgeDays', 730));
    });
  },
};
