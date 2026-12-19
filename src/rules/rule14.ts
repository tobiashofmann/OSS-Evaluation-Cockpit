// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule14: the default branch is protected, optionally with hardening (approvals, force pushes, deletions). */
export const rule14: Rule<RepoProvider> = {
  id: 'rule14',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const prot = await ctx.provider.getDefaultBranchProtection();
    if (!prot.protected) return opt(config, 'acceptRulesets', true) && prot.rulesetProtected === true;
    const github = ctx.repo.platform === 'github';
    const minApprovals = opt(config, 'minRequiredApprovals', 0);
    if (github && minApprovals > 0) {
      if (prot.requiredApprovals === undefined) throw new NotDeterminableError('Required approvals not readable (admin rights needed)');
      if (prot.requiredApprovals < minApprovals) return false;
    }
    if (opt(config, 'disallowForcePushes', false)) {
      if (prot.allowForcePushes === undefined) throw new NotDeterminableError('Force-push setting not readable (higher role needed)');
      if (prot.allowForcePushes) return false;
    }
    if (github && opt(config, 'disallowDeletions', false)) {
      if (prot.allowDeletions === undefined) throw new NotDeterminableError('Deletion setting not readable (admin rights needed)');
      if (prot.allowDeletions) return false;
    }
    return true;
  },
};
