// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/**
 * Subtracts calendar months in UTC.
 * @param base reference time
 * @param months number of months
 */
export function monthsBefore(base: Date, months: number): Date {
  const d = new Date(base);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() - months);
  // A day the target month does not have would move the date into the next month; use the last day instead.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d;
}

/** rule26: the share of old issues (older than `olderThanMonths`) that saw activity in `activityDays` reaches `minHandledPercentage`. */
export const rule26: Rule<RepoProvider> = {
  id: 'rule26',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const onNone = opt<string>(config, 'onNoOldIssues', 'pass') === 'pass';
    if (!(await ctx.provider.getProject()).issuesEnabled) return onNone;
    const t = now(ctx);
    const { handled, unhandled } = await ctx.provider.countOldIssues(
      monthsBefore(t, opt(config, 'olderThanMonths', 18)).toISOString(),
      daysBefore(t, opt(config, 'activityDays', 180)).toISOString(),
    );
    if (handled + unhandled === 0) return onNone;
    return (handled / (handled + unhandled)) * 100 >= opt(config, 'minHandledPercentage', 50);
  },
};
