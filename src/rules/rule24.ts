// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule24: the community health percentage reaches `min_health_percentage` (default 100). */
export const rule24: Rule<RepoProvider> = {
  id: 'rule24',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const pct = (await ctx.provider.getCommunityHealth()).healthPercentage;
    if (typeof pct !== 'number' || pct < 0 || pct > 100) throw new NotDeterminableError('health_percentage is missing or not between 0 and 100');
    return pct >= opt(config, 'min_health_percentage', 100);
  },
};
