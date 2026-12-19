// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoEntry, RepoProvider } from '../providers/types';
import { opt } from './util';

const TEMPLATE_EXT = /\.(md|ya?ml)$/i;

/** rule25: at least `minTemplates` issue templates exist. */
export const rule25: Rule<RepoProvider> = {
  id: 'rule25',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const min = opt(config, 'minTemplates', 1);
    const github = ctx.repo.platform === 'github';
    let templates: RepoEntry[];
    if (github) {
      const dir = (await ctx.provider.listDir('.github/ISSUE_TEMPLATE')).filter(
        (e) => e.type === 'file' && TEMPLATE_EXT.test(e.name) && !/^config\.ya?ml$/i.test(e.name) && e.size > 0,
      );
      const singles: RepoEntry[] = [];
      for (const d of ['', 'docs', '.github']) {
        const f = await ctx.provider.getFile(d ? `${d}/ISSUE_TEMPLATE.md` : 'ISSUE_TEMPLATE.md');
        if (f && f.size > 0) singles.push(f);
      }
      templates = [...dir, ...singles];
      if (templates.length < min && opt(config, 'includeOrgDefaults', true)) {
        return (await ctx.provider.getCommunityHealth()).files.issue_template;
      }
    } else {
      templates = (await ctx.provider.listDir('.gitlab/issue_templates')).filter((e) => e.type === 'file' && /\.md$/i.test(e.name));
    }
    return templates.length >= min;
  },
};
