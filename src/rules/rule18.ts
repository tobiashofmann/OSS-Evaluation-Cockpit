// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { fileExists, opt } from './util';

/**
 * rule18: a security policy (`filename`, default SECURITY.md) exists in one of the search paths or, with
 * `includeOrgDefaults` (default on), as a default of the owner (GitHub: the owner's `.github` repository), which
 * GitHub applies to every repository without its own file.
 */
export const rule18: Rule<RepoProvider> = {
  id: 'rule18',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    if (await fileExists(ctx, config)) return true;
    if (ctx.repo.platform !== 'github' || !opt(config, 'includeOrgDefaults', true)) return false;
    return ctx.provider.hasOwnerDefaultFile(String(config.config.filename), opt(config, 'requireNonEmpty', true));
  },
};
