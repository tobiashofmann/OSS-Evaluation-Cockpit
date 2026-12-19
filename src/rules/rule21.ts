// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/** rule21: the latest merged PRs/MRs were checked by CI and the checks passed. */
export const rule21: Rule<RepoProvider> = {
  id: 'rule21',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const since = daysBefore(now(ctx), opt(config, 'days', 180)).toISOString();
    const limit = Math.min(opt(config, 'prsToCheck', 5), 30);
    const prs = await ctx.provider.listMergedChangeRequests(since, limit);
    if (prs.length === 0) return opt<string>(config, 'onNoPullRequests', 'fail') === 'pass';
    const passed = prs.filter((p) => p.checks === 'passed').length;
    return (passed / prs.length) * 100 >= opt(config, 'minPassedPercentage', 60);
  },
};
