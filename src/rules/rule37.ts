// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/** rule37: the share of closed issues among those created in the last `days` reaches `minClosedPercentage`. */
export const rule37: Rule<RepoProvider> = {
  id: 'rule37',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const onNone = opt<string>(config, 'onNoIssues', 'pass') === 'pass';
    if (!(await ctx.provider.getProject()).issuesEnabled) return onNone;
    const { total, closed } = await ctx.provider.countIssueClosure(daysBefore(now(ctx), opt(config, 'days', 365)).toISOString());
    if (total === 0) return onNone;
    return (closed / total) * 100 >= opt(config, 'minClosedPercentage', 60);
  },
};
