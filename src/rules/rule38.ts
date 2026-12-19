// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { daysBefore, now, opt, parseDate } from './util';

/** rule38: the default branch received a commit within `last_commit_days` (committer date; empty repo fails). */
export const rule38: Rule<RepoProvider> = {
  id: 'rule38',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    let date: string | undefined;
    try {
      date = await ctx.provider.getLastCommitDate(opt(config, 'excludeBots', false));
    } catch (e) {
      if ((e as { status?: number }).status === 409) return false; // GitHub: empty repository
      throw e;
    }
    if (date === undefined) return false;
    return parseDate(date, 'committer date') >= daysBefore(now(ctx), opt(config, 'last_commit_days', 90));
  },
};
