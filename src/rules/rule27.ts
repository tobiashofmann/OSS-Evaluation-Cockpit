// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { opt } from './util';
import { loadVulns } from './vulns';

/** rule27 (conditional, prio 0): no source reports more than `maxCritical` critical vulnerabilities. */
export const rule27: Rule<RepoProvider> = {
  id: 'rule27',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return Object.keys(await loadVulns(ctx, config)).length > 0;
  },
  async run(ctx, config) {
    const data = await loadVulns(ctx, config);
    const max = opt(config, 'maxCritical', 0);
    return Object.values(data).every((s) => s.critical <= max);
  },
};
