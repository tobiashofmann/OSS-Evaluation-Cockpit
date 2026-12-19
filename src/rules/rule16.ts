// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { cfgNumber, daysBefore, now, opt, parseDate } from './util';

/** rule16: the last activity (code or project, see `dateField`) is within `last_updated_days`. Future dates count as current. */
export const rule16: Rule<RepoProvider> = {
  id: 'rule16',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const field = opt<string>(config, 'dateField', 'lastCodeActivity');
    const value =
      field === 'lastProjectActivity' ? (await ctx.provider.getProject()).lastProjectActivity : await ctx.provider.getLastCodeActivity();
    return parseDate(value, field) >= daysBefore(now(ctx), cfgNumber(config, 'last_updated_days'));
  },
};
