// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule, RuleOutcome } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt } from './util';

/** rule29: at least `min` distinct active maintainers (merged or committed within `activityDays`). A failure says who was found. */
export const rule29: Rule<RepoProvider> = {
  id: 'rule29',
  platforms: ['github', 'gitlab'],
  async run(ctx, config): Promise<boolean | RuleOutcome> {
    const days = opt(config, 'activityDays', 180);
    const min = opt(config, 'min', 2);
    const people = [...new Set(await ctx.provider.getActiveMaintainers(daysBefore(now(ctx), days).toISOString(), opt(config, 'excludeBots', true), min))];
    if (people.length >= min) return true;
    const found = people.length;
    const text = `${found} of ${min} needed active maintainers in ${days} days`;
    // GitLab identifies some people only by e-mail address, which must not end up in published results.
    if (found === 0 || people.some((p) => p.includes('@'))) return { result: false, reason: { text, key: 'maintainers', params: { found, min, days } } };
    const names = people.join(', ');
    return { result: false, reason: { text: `${text}: ${names}`, key: 'maintainersNamed', params: { found, min, days, names } } };
  },
};
