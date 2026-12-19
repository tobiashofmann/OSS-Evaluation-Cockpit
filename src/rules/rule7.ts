// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { requireNumber } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber } from './util';

/** rule7: the project has at least `min` forks. */
export const rule7: Rule<RepoProvider> = {
  id: 'rule7',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    return requireNumber((await ctx.provider.getProject()).forks, 'forks') >= cfgNumber(config, 'min');
  },
};
