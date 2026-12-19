// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { combineChecks } from './checks';
import { opt } from './util';

/** rule22 (conditional, prio 0): vulnerability and secret monitoring is enabled. */
export const rule22: Rule<RepoProvider> = {
  id: 'rule22',
  platforms: ['github', 'gitlab'],
  /** GitHub needs admin rights on the repo; GitLab has no technical prerequisite. */
  async precondition(ctx) {
    return ctx.repo.platform === 'gitlab' || (await ctx.provider.getProject()).isAdmin;
  },
  async run(ctx, config) {
    const checks = opt<string[]>(config, 'checks', ['dependencyAlerts', 'secretScanning']);
    return combineChecks(checks, opt(config, 'mode', 'any'), async (check) => {
      if (check === 'dependencyAlerts') return ctx.provider.isDependencyAlertsEnabled();
      if (check === 'secretScanning') return ctx.provider.isSecretScanningEnabled();
      throw new NotDeterminableError(`Unknown check "${check}"`);
    });
  },
};
