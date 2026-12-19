// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/**
 * rule47: the project has documentation: a non-empty docs folder, (with `acceptWebsite`) a homepage or Pages site, or,
 * for a guidance project, a README with at least `guidanceReadmeMinLength` characters (0 turns that off): there the
 * content often is the documentation.
 */
export const rule47: Rule<RepoProvider> = {
  id: 'rule47',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    for (const dir of opt<string[]>(config, 'docsPaths', ['docs', 'doc', 'documentation'])) {
      if ((await ctx.provider.listDir(dir)).length > 0) return true;
    }
    if (opt(config, 'acceptWebsite', true)) {
      if ((await ctx.provider.getProject()).homepage?.trim()) return true;
      if ((await ctx.provider.getPagesUrl()) !== null) return true;
    }
    const minReadme = opt(config, 'guidanceReadmeMinLength', 2000);
    if (ctx.repo.projectType !== 'guidance' || minReadme <= 0) return false;
    const readme = await ctx.provider.getReadmeText();
    return readme !== null && readme.trim().length >= minReadme;
  },
};
