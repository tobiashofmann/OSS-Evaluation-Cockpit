// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';

/** rule5: the license is on the allow list (GitHub: exact SPDX id, GitLab: case-insensitive key). */
export const rule5: Rule<RepoProvider> = {
  id: 'rule5',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const licenses = config.config.licenses;
    if (!Array.isArray(licenses) || licenses.length === 0) throw new NotDeterminableError('Config "licenses" must be a non-empty list');
    const license = (await ctx.provider.getProject()).license;
    if (!license) return false;
    if (ctx.repo.platform === 'gitlab') return licenses.some((l) => String(l).toLowerCase() === license.toLowerCase());
    return licenses.includes(license);
  },
};
