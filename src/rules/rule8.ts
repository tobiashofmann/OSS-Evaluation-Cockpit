// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { requireNumber } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber } from './util';

/** rule8: the project has at least `min` stars. */
export const rule8: Rule<RepoProvider> = {
  id: 'rule8',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    return requireNumber((await ctx.provider.getProject()).stars, 'stars') >= cfgNumber(config, 'min');
  },
};
