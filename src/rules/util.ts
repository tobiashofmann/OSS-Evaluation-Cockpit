// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError } from '../core/errors';
import type { RuleConfig, RuleContext } from '../core/types';
import type { RepoProvider } from '../providers/types';
import { withTimeout } from '../providers/timeout';

/** Rule context with the normalized provider. */
export type Ctx = RuleContext<RepoProvider>;

/**
 * `fetch` for the requests a rule makes itself (npm, OSV, Scorecard), with the time limit of the run.
 * Not for rule19: its website check has its own guarded fetch and time limit.
 * @param ctx rule context
 */
export const ruleFetch = (ctx: Ctx): typeof fetch => withTimeout(ctx.services?.fetch ?? fetch, ctx.services?.timeoutMs);

const DAY_MS = 86_400_000;

/**
 * Reads a config value, falling back to the schema default when the key is missing.
 * @param config rule config entry
 * @param key key below `config.rules.ruleN.config`
 * @param fallback default from the schema
 */
export function opt<T>(config: RuleConfig, key: string, fallback: T): T {
  const v = config.config[key];
  return v === undefined ? fallback : (v as T);
}

/**
 * Reads a mandatory number from the rule config.
 * @throws NotDeterminableError if the value is missing or not a number
 */
export function cfgNumber(config: RuleConfig, key: string): number {
  const v = config.config[key];
  if (typeof v !== 'number') throw new NotDeterminableError(`Config "${key}" must be a number`);
  return v;
}

/**
 * Current time of the context (injectable for tests).
 * @param ctx rule context
 */
export function now(ctx: Ctx): Date {
  return ctx.services?.now?.() ?? new Date();
}

/**
 * Date `days` before `base`.
 * @param base reference time
 * @param days number of days
 */
export function daysBefore(base: Date, days: number): Date {
  return new Date(base.getTime() - days * DAY_MS);
}

/**
 * Parses an API date string.
 * @param value ISO date from an API
 * @param field field name for the error message
 * @throws NotDeterminableError if missing or not a valid date
 */
export function parseDate(value: string | undefined, field: string): Date {
  const d = value ? new Date(value) : undefined;
  if (!d || Number.isNaN(d.getTime())) throw new NotDeterminableError(`Field "${field}" is missing or not a valid date`);
  return d;
}

/**
 * Converts a simple glob (`*` wildcard) to a regular expression matching the whole name.
 * @param glob e.g. `dependabot/*`
 */
export function globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

/**
 * Tests a name against a list of globs.
 * @param name e.g. a branch name
 * @param globs glob patterns
 */
export function matchesAny(name: string, globs: readonly string[]): boolean {
  return globs.some((g) => globToRegExp(g).test(name));
}

/**
 * Shared implementation of the "file exists" rules (support, security, code of conduct, contributing).
 * Only HTTP 404 counts as "not found"; other errors propagate.
 * @param ctx rule context
 * @param config rule config with `filename`, `searchPaths`, `requireNonEmpty`
 * @returns `true` if a non-empty (unless disabled) file with the exact name exists in a search path
 */
export async function fileExists(ctx: Ctx, config: RuleConfig): Promise<boolean> {
  const filename = config.config.filename;
  if (typeof filename !== 'string' || filename === '') throw new NotDeterminableError('Config "filename" is missing');
  const searchPaths = opt<string[]>(config, 'searchPaths', ['', '.github', '.gitlab', 'docs']);
  const requireNonEmpty = opt(config, 'requireNonEmpty', true);
  for (const dir of searchPaths) {
    const file = await ctx.provider.getFile(dir ? `${dir}/${filename}` : filename);
    if (file && file.name === filename && (!requireNonEmpty || file.size > 0)) return true;
  }
  return false;
}
