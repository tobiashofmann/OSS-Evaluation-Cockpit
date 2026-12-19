// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, matchesAny, opt } from './util';

/** rule1: number of branches (ignoring bot branches) is at least `min`. */
export const rule1: Rule<RepoProvider> = {
  id: 'rule1',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const ignore = opt<string[]>(config, 'ignoreBranchPatterns', ['dependabot/*', 'renovate/*']);
    const branches = await ctx.provider.listBranches();
    return branches.filter((b) => !matchesAny(b.name, ignore)).length >= cfgNumber(config, 'min');
  },
};
