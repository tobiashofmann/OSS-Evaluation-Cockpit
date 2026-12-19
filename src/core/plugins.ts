// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Platform, Rule } from './types';
import type { RuleRegistry } from './registry';

const PLATFORMS: Platform[] = ['github', 'gitlab'];

/**
 * Checks that an unknown module export has the shape of a {@link Rule}.
 * @param value candidate export
 * @param source module path used in error messages
 * @returns the value typed as Rule
 * @throws Error describing the first violation
 */
export function assertRule(value: unknown, source: string): Rule {
  const r = value as Partial<Rule> | null;
  if (!r || typeof r !== 'object') throw new Error(`${source}: export is not an object`);
  if (typeof r.id !== 'string' || !/^rule\d+$|^[\w-]+$/.test(r.id)) throw new Error(`${source}: "id" must be a string`);
  if (!Array.isArray(r.platforms) || r.platforms.length === 0 || !r.platforms.every((p) => PLATFORMS.includes(p))) {
    throw new Error(`${source}: "platforms" must be a non-empty list of github/gitlab`);
  }
  if (typeof r.run !== 'function') throw new Error(`${source}: "run" must be a function`);
  if (r.precondition !== undefined && typeof r.precondition !== 'function') {
    throw new Error(`${source}: "precondition" must be a function`);
  }
  return r as Rule;
}

/**
 * Loads user rules from module paths listed in `config.pluginRules` and registers them.
 * A module may export the rule as `default` or as `rule`, or an array of rules as `rules`.
 * @param paths module paths from the config
 * @param registry target registry
 * @param importer module loader, defaults to dynamic `import()`; injectable for tests
 */
export async function loadPluginRules(
  paths: readonly string[],
  registry: RuleRegistry,
  importer: (path: string) => Promise<Record<string, unknown>> = (p) => import(p),
): Promise<void> {
  for (const path of paths) {
    const mod = await importer(path);
    const exported = mod.rules ?? mod.default ?? mod.rule;
    const list = Array.isArray(exported) ? exported : [exported];
    for (const item of list) registry.register(assertRule(item, path));
  }
}
