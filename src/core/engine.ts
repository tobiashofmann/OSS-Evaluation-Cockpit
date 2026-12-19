// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { NotDeterminableError, RequestTimeoutError } from './errors';
import { appliesToProjectType } from './projectTypes';
import type { RuleRegistry } from './registry';
import type { Config, Rule, RuleConfig, RuleContext, RuleResult } from './types';

/** Receives non-fatal warnings (e.g. rule without config entry). */
export type WarnFn = (message: string) => void;

/** Reports which rule is about to run: `done` rules of `total` applicable ones have finished. */
export type RuleProgressFn = (info: { id: string; title: string; done: number; total: number }) => void;

/** State of a rule during a run. `error` means the rule could not be determined ("failed to run"). */
export type RuleState = 'waiting' | 'running' | 'passed' | 'failed' | 'error' | 'skipped';

/** A rule entering a state. */
export interface RuleEvent {
  id: string;
  title: string;
  state: RuleState;
  /** Why the rule was skipped, the error message, or the reason of the result. */
  note?: string;
}

/** Optional settings of {@link runRules}. */
export interface RunRulesOptions {
  /** How many rules may run at the same time. Default 1. */
  concurrency?: number;
  /** Called for every state change of a rule. Skipped and waiting rules are reported before the first rule starts. */
  onState?: (event: RuleEvent) => void;
}

/** Why a configured rule does not apply to the repository, or `undefined` if it does. */
function skipReason(ctx: RuleContext, rule: Rule, cfg: RuleConfig): string | undefined {
  const platform = ctx.repo.platform;
  if (!cfg.enabled) return 'disabled in the config';
  if ((cfg.platforms && !cfg.platforms.includes(platform)) || !rule.platforms.includes(platform)) return `not for ${platform}`;
  if (!appliesToProjectType(cfg, ctx.repo.projectType)) return `not for ${ctx.repo.projectType} projects`;
  if (ctx.repo.disabledRules?.includes(rule.id)) return 'disabled for this repository';
  return undefined;
}

/**
 * Runs all applicable rules for one repository.
 *
 * A rule runs only if it is enabled, the project type is allowed by `projectTypes`, the repo platform is allowed by
 * `platforms` and supported by the rule, it is not listed in the repo's `disabledRules`, and a prio 0
 * precondition holds. Skipped rules produce no result. A failing rule never aborts the others.
 * @param ctx repository and provider
 * @param config parsed `config.json`
 * @param registry available rules
 * @param warn optional warning sink
 * @param onRule optional progress callback, called before each rule runs
 * @param options parallelism and state reporting
 * @returns one result per executed rule, in registry order
 */
export async function runRules(
  ctx: RuleContext,
  config: Config,
  registry: RuleRegistry,
  warn: WarnFn = () => undefined,
  onRule?: RuleProgressFn,
  options: RunRulesOptions = {},
): Promise<RuleResult[]> {
  const report = options.onState ?? (() => undefined);
  const queue: { rule: Rule; cfg: RuleConfig }[] = [];
  for (const rule of registry.list()) {
    const cfg = config.rules[rule.id];
    if (!cfg) {
      warn(`No config entry for ${rule.id}, skipped`);
      continue;
    }
    const reason = skipReason(ctx, rule, cfg);
    if (reason) report({ id: rule.id, title: cfg.title, state: 'skipped', note: reason });
    else queue.push({ rule, cfg });
  }
  for (const { rule, cfg } of queue) report({ id: rule.id, title: cfg.title, state: 'waiting' });

  const results: (RuleResult | undefined)[] = new Array<RuleResult | undefined>(queue.length);
  let next = 0;
  let done = 0;
  const runOne = async (index: number): Promise<void> => {
    const { rule, cfg } = queue[index]!;
    const event = { id: rule.id, title: cfg.title };
    const base = { ...event, description: cfg.description, prio: cfg.prio };
    onRule?.({ ...event, done, total: queue.length });
    report({ ...event, state: 'running' });
    let result: RuleResult | undefined;
    try {
      if (!rule.precondition || (await rule.precondition(ctx, cfg))) {
        const outcome = await rule.run(ctx, cfg);
        result = typeof outcome === 'object' ? { ...base, result: outcome.result, ...(outcome.reason ? { reason: outcome.reason } : {}) } : { ...base, result: outcome };
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      result = { ...base, result: false, error: e instanceof NotDeterminableError || e instanceof RequestTimeoutError ? message : `Unexpected error: ${message}` };
    }
    results[index] = result;
    done++;
    if (!result) report({ ...event, state: 'skipped', note: 'precondition not met' });
    else if (result.error !== undefined) report({ ...event, state: 'error', note: result.error });
    else report({ ...event, state: result.result ? 'passed' : 'failed', ...(result.reason ? { note: result.reason.text } : {}) });
  };
  const worker = async (): Promise<void> => {
    while (next < queue.length) await runOne(next++);
  };
  const workers = Math.min(Math.max(1, Math.floor(options.concurrency ?? 1) || 1), queue.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results.filter((r): r is RuleResult => r !== undefined);
}
