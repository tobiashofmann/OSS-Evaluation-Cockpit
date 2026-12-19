// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';

/** rule10: `archived` and `disabled` match the configured values; optionally the repo must be public. */
export const rule10: Rule<RepoProvider> = {
  id: 'rule10',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const p = await ctx.provider.getProject();
    if (p.archived !== opt(config, 'archived', false)) return false;
    if (p.disabled !== opt(config, 'disabled', false)) return false;
    return !opt(config, 'requirePublic', false) || p.isPublic;
  },
};
