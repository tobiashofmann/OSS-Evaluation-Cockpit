// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { communityFileExists } from './communityFile';

/** rule34: a code of conduct exists (file or, on GitHub, community profile). */
export const rule34: Rule<RepoProvider> = {
  id: 'rule34',
  platforms: ['github', 'gitlab'],
  run: (ctx, config) => communityFileExists(ctx, config, ['code_of_conduct']),
};
