// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, opt } from './util';

/**
 * rule12: at least `min` releases (drafts never, pre-releases only with `includePrereleases`). Only the newest releases
 * are read, so a miss is not determinable if there may be older ones.
 */
export const rule12: Rule<RepoProvider> = {
  id: 'rule12',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const includePre = opt(config, 'includePrereleases', false);
    const releases = await ctx.provider.listReleases();
    const count = releases.filter((r) => includePre || !r.prerelease).length;
    const min = cfgNumber(config, 'min');
    if (count < min && (await ctx.provider.releasesCapped())) throw new NotDeterminableError(`Only ${count} of ${min} releases among the newest ones; older ones were not read`);
    return count >= min;
  },
};
