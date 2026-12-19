// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/**
 * rule40: a README exists and holds some text, at least `minLength` characters after trimming (default 10).
 * rule11 asks for a sufficiently long README; both read the same README.
 */
export const rule40: Rule<RepoProvider> = {
  id: 'rule40',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const text = await ctx.provider.getReadmeText();
    return text !== null && text.trim().length >= opt(config, 'minLength', 10);
  },
};
