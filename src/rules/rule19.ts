// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import { checkWebsite } from '../providers/website';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule19: the project names a website (homepage, Pages) and all found URLs are reachable. */
export const rule19: Rule<RepoProvider> = {
  id: 'rule19',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const sources = opt<string[]>(config, 'sources', ['homepage', 'pages']);
    const urls = new Set<string>();
    if (sources.includes('homepage')) {
      const homepage = (await ctx.provider.getProject()).homepage;
      if (homepage && homepage.trim() !== '') urls.add(homepage.trim());
    }
    if (sources.includes('pages')) {
      const pages = await ctx.provider.getPagesUrl();
      if (pages) {
        if (!pages.ready) return false;
        urls.add(pages.url);
      }
    }
    if (urls.size === 0) return !opt(config, 'requireWebsite', true);
    const options = {
      timeoutMs: opt(config, 'timeoutMs', 10000),
      maxRedirects: opt(config, 'maxRedirects', 5),
      fetch: ctx.services?.fetch,
      resolveHost: ctx.services?.resolveHost,
    };
    for (const url of urls) if (!(await checkWebsite(url, options))) return false;
    return true;
  },
};
