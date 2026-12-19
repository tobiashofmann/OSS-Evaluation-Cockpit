// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/**
 * rule49: changes reach the project through branches that are merged as pull/merge requests, so they can be reviewed
 * before they land. At least `min` requests were merged in the last `days` days; with `excludeBots` (default
 * on) requests of bots such as Dependabot or Renovate do not count. Only the 100 most recently updated merged requests
 * are read, so `min` is at most 100.
 */
export const rule49: Rule<RepoProvider> = {
  id: 'rule49',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const since = daysBefore(now(ctx), opt(config, 'days', 365)).toISOString();
    const excludeBots = opt(config, 'excludeBots', true);
    const merged = (await ctx.provider.listMergedChangeRequestAuthors(since)).filter((m) => !(excludeBots && m.bot));
    return merged.length >= opt(config, 'min', 5);
  },
};
