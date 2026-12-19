// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, opt } from './util';

const FLAGS = ['code_of_conduct', 'contributing', 'issue_template', 'pull_request_template', 'license', 'readme'] as const;

/** rule13: health percentage reaches `min_health_percentage` and all required community files exist. */
export const rule13: Rule<RepoProvider> = {
  id: 'rule13',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const health = await ctx.provider.getCommunityHealth();
    const pct = health.healthPercentage;
    if (typeof pct !== 'number' || pct < 0 || pct > 100) throw new NotDeterminableError('health_percentage is missing or not between 0 and 100');
    if (pct < cfgNumber(config, 'min_health_percentage')) return false;
    return FLAGS.every((f) => !opt(config, f, false) || health.files[f]);
  },
};
