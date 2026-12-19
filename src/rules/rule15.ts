// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, daysBefore, now, parseDate } from './util';

/** rule15: the project was created at least `min_days_old` days ago. */
export const rule15: Rule<RepoProvider> = {
  id: 'rule15',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const created = parseDate((await ctx.provider.getProject()).createdAt, 'created_at');
    return created <= daysBefore(now(ctx), cfgNumber(config, 'min_days_old'));
  },
};
