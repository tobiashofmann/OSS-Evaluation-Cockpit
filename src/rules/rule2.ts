// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, matchesAny, opt } from './util';

/** rule2: number of protected branches matching `branchPatterns` is at least `minProtectedBranches`. */
export const rule2: Rule<RepoProvider> = {
  id: 'rule2',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const patterns = opt<string[]>(config, 'branchPatterns', ['*']);
    const branches = await ctx.provider.listBranches();
    return branches.filter((b) => b.protected && matchesAny(b.name, patterns)).length >= cfgNumber(config, 'minProtectedBranches');
  },
};
