// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';
import { npmPackument } from '../providers/npm';
import type { RuleConfig } from '../core/types';
import type { NpmPackument } from '../providers/npm';
import type { RepoProvider } from '../providers/types';
import type { Ctx } from './util';
import { opt, ruleFetch } from './util';

const cache = new WeakMap<RepoProvider, Map<string, Promise<NpmPackument>>>();

/**
 * Loads the npm registry document of a package once per repository and run (shared by rule17, rule43 and rule48). A
 * failed request is not kept, so the next rule tries again.
 * @param ctx rule context
 * @param pkg package name
 * @throws HttpError for non-2xx responses (404: unknown package)
 */
export function loadPackument(ctx: Ctx, pkg: string): Promise<NpmPackument> {
  let perProvider = cache.get(ctx.provider);
  if (!perProvider) cache.set(ctx.provider, (perProvider = new Map()));
  let hit = perProvider.get(pkg);
  if (!hit) {
    hit = npmPackument(pkg, ruleFetch(ctx));
    perProvider.set(pkg, hit);
    const map = perProvider;
    hit.catch(() => map.delete(pkg));
  }
  return hit;
}

/**
 * Maps npm HTTP errors: 404 means the package is unknown (`false`), other HTTP errors are not determinable.
 * @param fn check that reads from npm
 */
export async function npmOr404(fn: () => Promise<boolean>): Promise<boolean> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.status === 404) return false;
      throw new NotDeterminableError(`npm: ${e.message}`);
    }
    throw e;
  }
}

/**
 * Precondition of the npm rules: without an npm package the rule is skipped if `onMissingPackage` is `skip`.
 * @param ctx rule context
 * @param config rule config
 * @param fallback default of `onMissingPackage`
 */
export function hasPackageOrFails(ctx: Ctx, config: RuleConfig, fallback: 'skip' | 'fail'): boolean {
  return !(opt<string>(config, 'onMissingPackage', fallback) === 'skip' && !ctx.repo.npmPackage);
}
