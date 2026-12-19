// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';

/**
 * rule36 (GitHub only): private vulnerability reporting is enabled, so a vulnerability can be reported privately
 * through the repository's Security tab, even without a SECURITY.md. GitLab has no such setting.
 */
export const rule36: Rule<RepoProvider> = {
  id: 'rule36',
  platforms: ['github'],
  async run(ctx) {
    return ctx.provider.isPrivateVulnerabilityReportingEnabled();
  },
};
