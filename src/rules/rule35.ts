// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { communityFileExists } from './communityFile';

/** rule35: a contribution guide exists (file or, on GitHub, community profile). */
export const rule35: Rule<RepoProvider> = {
  id: 'rule35',
  platforms: ['github', 'gitlab'],
  run: (ctx, config) => communityFileExists(ctx, config, ['contributing']),
};
