// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';

/** rule46: the project is an original repository, not a fork. */
export const rule46: Rule<RepoProvider> = {
  id: 'rule46',
  platforms: ['github', 'gitlab'],
  async run(ctx) {
    return !(await ctx.provider.getProject()).isFork;
  },
};
