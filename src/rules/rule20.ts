// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/** rule20: a CI configuration exists and the latest runs on the default branch succeed. */
export const rule20: Rule<RepoProvider> = {
  id: 'rule20',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    if (!(await ctx.provider.hasCiConfig())) return false;
    const maxAge = daysBefore(now(ctx), opt(config, 'maxRunAgeDays', 90));
    const runs = (await ctx.provider.listCiRuns())
      .filter((r) => (r.status === 'success' || r.status === 'failed') && new Date(r.createdAt) >= maxAge)
      .slice(0, opt(config, 'runsToCheck', 6));
    if (runs.length === 0) return false;
    const rate = (runs.filter((r) => r.status === 'success').length / runs.length) * 100;
    return rate >= opt(config, 'minSuccessRate', 60);
  },
};
