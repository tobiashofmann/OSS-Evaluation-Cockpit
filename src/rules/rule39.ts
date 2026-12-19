// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { combineChecks } from './checks';
import { opt } from './util';

const GH_UPDATES = [
  '.github/dependabot.yml', '.github/dependabot.yaml', 'renovate.json', 'renovate.json5', '.renovaterc', '.renovaterc.json',
  '.github/renovate.json', '.github/renovate.json5',
];
const GL_UPDATES = ['renovate.json', 'renovate.json5', '.renovaterc', '.renovaterc.json', '.github/renovate.json', '.github/renovate.json5', '.gitlab/renovate.json'];

/** rule39: automatic security checks are configured (dependency updates, code scanning). Uses public data only. */
export const rule39: Rule<RepoProvider> = {
  id: 'rule39',
  platforms: ['github', 'gitlab'],
  async run(ctx, config) {
    const checks = opt<string[]>(config, 'checks', ['dependencyUpdates', 'codeScanning']);
    return combineChecks(checks, opt(config, 'mode', 'any'), async (check) => {
      if (check === 'codeScanning') return ctx.provider.hasCodeScanning();
      if (check !== 'dependencyUpdates') throw new NotDeterminableError(`Unknown check "${check}"`);
      for (const path of ctx.repo.platform === 'github' ? GH_UPDATES : GL_UPDATES) {
        const file = await ctx.provider.getFile(path);
        if (file && file.size > 0) return true;
      }
      return false;
    });
  },
};
