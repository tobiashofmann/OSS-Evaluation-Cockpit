// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

const DAY = 86_400_000;
/** Activity window for the maintainers that count as team, the default of rule29 (`activityDays`). */
const MAINTAINER_DAYS = 180;

/**
 * People who count as team on GitHub besides the platform roles: active maintainers and authors of merged PRs.
 * @param provider repository access
 * @param sinceIso start of the activity window
 */
async function team(provider: RepoProvider, sinceIso: string): Promise<string[]> {
  const [maintainers, merged] = await Promise.all([provider.getActiveMaintainers(sinceIso, true), provider.listMergedChangeRequestAuthors(sinceIso)]);
  return [...new Set([...maintainers, ...merged.filter((m) => !m.bot && m.author).map((m) => m.author!)])];
}

/**
 * rule32: enough recent issues got a maintainer response within `responseDays`. With `excludeTeam` (default on) issues
 * opened by the team or by bots are not counted: they are often tracking items nobody else needs to answer. Besides
 * the platform roles, the active maintainers of the last 180 days (as in rule29) count as team, because GitHub
 * labels people with a private org membership as CONTRIBUTOR.
 */
export const rule32: Rule<RepoProvider> = {
  id: 'rule32',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const onNone = opt<string>(config, 'onNoIssues', 'pass') === 'pass';
    if (!(await ctx.provider.getProject()).issuesEnabled) return onNone;
    const t = now(ctx);
    const grace = daysBefore(t, opt(config, 'graceDays', 7));
    const issues = (await ctx.provider.getIssueResponses(daysBefore(t, opt(config, 'days', 365)).toISOString(), Math.min(opt(config, 'issuesToCheck', 20), 50), {
      excludeTeam: opt(config, 'excludeTeam', true),
      maintainers: ctx.repo.platform === 'github' ? await team(ctx.provider, daysBefore(t, MAINTAINER_DAYS).toISOString()) : [],
    }))
      .filter((i) => new Date(i.createdAt) <= grace);
    if (issues.length === 0) return onNone;
    const limit = opt(config, 'responseDays', 7) * DAY;
    const answered = issues.filter((i) => i.firstResponseAt && new Date(i.firstResponseAt).getTime() - new Date(i.createdAt).getTime() <= limit).length;
    return (answered / issues.length) * 100 >= opt(config, 'minRespondedPercentage', 70);
  },
};
