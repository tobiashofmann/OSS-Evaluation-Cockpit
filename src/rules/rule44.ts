// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule44 (bus factor): the person with the most commits has at most `maxTopSharePercentage` % of them. */
export const rule44: Rule<RepoProvider> = {
  id: 'rule44',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const excludeBots = opt(config, 'excludeBots', true);
    const commits = (await ctx.provider.listContributors()).filter((c) => !(excludeBots && c.isBot)).map((c) => c.contributions);
    const total = commits.reduce((sum, n) => sum + n, 0);
    if (total === 0) return false;
    return (Math.max(...commits) / total) * 100 <= opt(config, 'maxTopSharePercentage', 80);
  },
};
