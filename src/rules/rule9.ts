// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { requireNumber } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber } from './util';

/** rule9 (GitHub only): the project has at least `min` watchers. */
export const rule9: Rule<RepoProvider> = {
  id: 'rule9',
  platforms: ['github'],
  async run(ctx, config) {
    return requireNumber((await ctx.provider.getProject()).watchers, 'subscribers_count') >= cfgNumber(config, 'min');
  },
};
