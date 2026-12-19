// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { hasPackageOrFails, loadPackument, npmOr404 } from './npmPackage';

/** rule48: the license of the latest npm version is the license of the repository (case-insensitive). */
export const rule48: Rule<RepoProvider> = {
  id: 'rule48',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return hasPackageOrFails(ctx, config, 'skip');
  },
  async run(ctx) {
    const pkg = ctx.repo.npmPackage;
    if (!pkg) return false;
    return npmOr404(async () => {
      const repoLicense = (await ctx.provider.getProject()).license;
      const npmLicense = (await loadPackument(ctx, pkg)).license;
      return repoLicense !== undefined && npmLicense !== undefined && repoLicense.toLowerCase() === npmLicense.toLowerCase();
    });
  },
};
