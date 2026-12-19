// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import semver from 'semver';
import { HttpError, NotDeterminableError } from '../core/errors';
import type { Rule } from '../core/types';
import { npmDocument } from '../providers/npm';
import type { RepoProvider } from '../providers/types';
import { opt, ruleFetch } from './util';

const CONCURRENCY = 5;

/** rule33: enough direct dependencies of the latest npm release allow the current major version of the dependency. */
export const rule33: Rule<RepoProvider> = {
  id: 'rule33',
  platforms: ['github', 'gitlab'],
  async precondition(ctx, config) {
    return !(opt<string>(config, 'onMissingPackage', 'skip') === 'skip' && !ctx.repo.npmPackage);
  },
  async run(ctx, config) {
    const pkg = ctx.repo.npmPackage;
    if (!pkg) return false;
    const doFetch = ruleFetch(ctx);
    try {
      const doc = await npmDocument(pkg, doFetch);
      const all = { ...(opt(config, 'includeDevDependencies', false) ? doc.devDependencies : {}), ...doc.dependencies };
      const deps = Object.entries(all)
        .filter(([, range]) => semver.validRange(range) !== null && !/^(file|workspace|git|https?):/.test(range))
        .slice(0, opt(config, 'maxDependencies', 100));
      if (deps.length === 0) return true;
      let current = 0;
      for (let i = 0; i < deps.length; i += CONCURRENCY) {
        const flags = await Promise.all(
          deps.slice(i, i + CONCURRENCY).map(async ([name, range]) => {
            const latest = (await npmDocument(name, doFetch)).latest;
            const major = latest ? semver.major(latest) : undefined;
            return major !== undefined && semver.intersects(range, `>=${major}.0.0 <${major + 1}.0.0-0`);
          }),
        );
        current += flags.filter(Boolean).length;
      }
      return (current / deps.length) * 100 >= opt(config, 'minCurrentPercentage', 80);
    } catch (e) {
      if (e instanceof HttpError) {
        if (e.status === 404) return false;
        throw new NotDeterminableError(`npm: ${e.message}`);
      }
      throw e;
    }
  },
};
