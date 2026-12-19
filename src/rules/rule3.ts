// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, daysBefore, now, opt } from './util';

/** rule3: of the issues changed within the last `days`, at most `maxOpenPercentage` % are still open. */
export const rule3: Rule<RepoProvider> = {
  id: 'rule3',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const project = await ctx.provider.getProject();
    if (!project.issuesEnabled) return opt<string>(config, 'onIssuesDisabled', 'pass') === 'pass';
    const since = daysBefore(now(ctx), cfgNumber(config, 'days')).toISOString();
    const maxOpen = cfgNumber(config, 'maxOpenPercentage');
    const { open, total } = await ctx.provider.countIssuesSince(since, !opt(config, 'excludePullRequests', true));
    if (total === 0) return opt<string>(config, 'onNoIssues', 'pass') === 'pass';
    return (open / total) * 100 <= maxOpen;
  },
};
