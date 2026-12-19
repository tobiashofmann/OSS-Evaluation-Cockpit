// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { RuleConfig } from '../core/types';
import type { Ctx } from './util';
import { fileExists, opt } from './util';

/**
 * File rule with GitHub org defaults: besides the search paths, the community profile may report the file
 * (other extension or default from the organization's `.github` repo).
 * @param ctx rule context
 * @param config rule config
 * @param profileKeys keys of `files` in the community profile that also satisfy the rule
 */
export async function communityFileExists(ctx: Ctx, config: RuleConfig, profileKeys: ('contributing' | 'code_of_conduct')[]): Promise<boolean> {
  if (await fileExists(ctx, config)) return true;
  if (ctx.repo.platform !== 'github' || !opt(config, 'includeOrgDefaults', true)) return false;
  const files = (await ctx.provider.getCommunityHealth()).files;
  return profileKeys.some((k) => files[k]);
}
