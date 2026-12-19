// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';
import { loadVulns } from './vulns';

/** rule28 (conditional, prio 0): no source reports more than `maxHigh` high vulnerabilities (critical ones are rule27). */
export const rule28: Rule<RepoProvider> = {
  id: 'rule28',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return Object.keys(await loadVulns(ctx, config)).length > 0;
  },
  async run(ctx, config) {
    const data = await loadVulns(ctx, config);
    const max = opt(config, 'maxHigh', 3);
    return Object.values(data).every((s) => s.high <= max);
  },
};
