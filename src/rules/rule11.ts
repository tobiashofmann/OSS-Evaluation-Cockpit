// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber } from './util';

/** rule11: a README exists and its trimmed text has at least `minLength` characters. */
export const rule11: Rule<RepoProvider> = {
  id: 'rule11',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const text = await ctx.provider.getReadmeText();
    return text !== null && text.trim().length >= cfgNumber(config, 'minLength');
  },
};
