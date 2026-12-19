// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule23: at least `min` project boards are assigned (GitHub Projects v2, GitLab issue boards). */
export const rule23: Rule<RepoProvider> = {
  id: 'rule23',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    return (await ctx.provider.countBoards(opt(config, 'includeClosed', false))) >= opt(config, 'min', 1);
  },
};
