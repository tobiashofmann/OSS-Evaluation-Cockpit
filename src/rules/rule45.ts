// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';

/** rule45: the project belongs to an organization (GitHub) or group (GitLab), not to a personal account. */
export const rule45: Rule<RepoProvider> = {
  id: 'rule45',
  platforms: ['github', 'gitlab'],
  async run(ctx) {
    return (await ctx.provider.getProject()).ownerIsOrg;
  },
};
