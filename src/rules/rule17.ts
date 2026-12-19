// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError, requireNumber } from '../core/errors';
import type { Rule } from '../core/types';
import { normalizeRepoUrl, npmDownloads } from '../providers/npm';
import type { RepoProvider } from '../providers/types';
import { hasPackageOrFails, loadPackument, npmOr404 } from './npmPackage';
import { cfgNumber, opt, ruleFetch } from './util';

const PERIODS = ['last-year', 'last-month', 'last-week'] as const;

/** rule17: npm downloads in the configured period reach `downloads`; the package must point to this repo. */
export const rule17: Rule<RepoProvider> = {
  id: 'rule17',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return hasPackageOrFails(ctx, config, 'fail');
  },
  async run(ctx, config) {
    const pkg = ctx.repo.npmPackage;
    if (!pkg) return false;
    const period = PERIODS.find((p) => config.config[p] === true);
    if (!period) throw new NotDeterminableError('No period flag (last-year, last-month, last-week) is enabled');
    const doFetch = ruleFetch(ctx);
    return npmOr404(async () => {
      if (opt(config, 'verifyRepositoryLink', true)) {
        const { repositoryUrl } = await loadPackument(ctx, pkg);
        const project = await ctx.provider.getProject();
        const expected = `${project.host}/${ctx.repo.owner}/${ctx.repo.repo}`.toLowerCase();
        if (normalizeRepoUrl(repositoryUrl) !== expected) return false;
      }
      const downloads = requireNumber(await npmDownloads(pkg, period, doFetch), 'downloads');
      return downloads >= cfgNumber(config, 'downloads');
    });
  },
};
