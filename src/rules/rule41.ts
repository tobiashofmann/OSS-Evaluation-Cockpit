// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/**
 * rule41: the project has a license: one the platform recognizes (any license, also Creative Commons), or, with
 * `acceptLicenseFiles`, a non-empty license file or a `LICENSES/` folder (REUSE), which the platform cannot always read.
 */
export const rule41: Rule<RepoProvider> = {
  id: 'rule41',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    if ((await ctx.provider.getProject()).license !== undefined) return true;
    if (!opt(config, 'acceptLicenseFiles', true)) return false;
    for (const name of opt<string[]>(config, 'filenames', ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'])) {
      const file = await ctx.provider.getFile(name);
      if (file && file.size > 0) return true;
    }
    return (await ctx.provider.listDir('LICENSES')).some((e) => e.type === 'file');
  },
};
