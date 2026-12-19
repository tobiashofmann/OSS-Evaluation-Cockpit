// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, opt } from './util';

/** rule4: number of contributors (bots excluded by default) is at least `min`. */
export const rule4: Rule<RepoProvider> = {
  id: 'rule4',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const excludeBots = opt(config, 'excludeBots', true);
    const contributors = await ctx.provider.listContributors();
    return contributors.filter((c) => !(excludeBots && c.isBot)).length >= cfgNumber(config, 'min');
  },
};
