// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/**
 * rule6: the wiki feature matches `available`, optionally with at least one page (`requireContent`).
 * With `onDisabled: "pass"` a disabled wiki is fine (the content may live elsewhere), but an enabled wiki needs pages.
 */
export const rule6: Rule<RepoProvider> = {
  id: 'rule6',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const available = opt(config, 'available', true);
    const enabled = (await ctx.provider.getProject()).wikiEnabled;
    if (enabled !== available) return !enabled && opt<'pass' | 'fail'>(config, 'onDisabled', 'fail') === 'pass';
    if (available && opt(config, 'requireContent', false)) return ctx.provider.hasWikiPages();
    return true;
  },
};
