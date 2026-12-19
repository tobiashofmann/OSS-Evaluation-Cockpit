// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule42: changes are documented: the newest release has notes, or a changelog file exists. */
export const rule42: Rule<RepoProvider> = {
  id: 'rule42',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    if (opt(config, 'acceptReleaseNotes', true)) {
      // The release list is shared with other rules, so it is checked before the file requests.
      const newest = [...(await ctx.provider.listReleases())].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0];
      if (newest?.hasNotes) return true;
    }
    for (const dir of opt<string[]>(config, 'searchPaths', ['', 'docs'])) {
      for (const name of opt<string[]>(config, 'filenames', ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md'])) {
        const file = await ctx.provider.getFile(dir ? `${dir}/${name}` : name);
        if (file && file.size > 0) return true;
      }
    }
    return false;
  },
};
