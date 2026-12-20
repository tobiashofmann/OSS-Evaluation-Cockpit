// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { ProjectType } from './projectTypes';

export type { ProjectType };

/** Hosting platform of a repository. */
export type Platform = 'github' | 'gitlab';

/**
 * Rule priority. 1 = critical (red), 2 = warning (yellow), 3 = information (blue),
 * 0 = conditional rule without traffic light (see RULES.md section 5).
 */
export type Prio = 0 | 1 | 2 | 3;

/** General effort to fulfil a failed rule, the same for every project (RULES.md section 2.1). */
export type Complexity = 'low' | 'medium' | 'high';

/** Per-rule entry of `config.rules.ruleN`. `config` holds the thresholds of the rule. */
export interface RuleConfig {
  enabled: boolean;
  platforms?: Platform[];
  /** Project types the rule applies to; all types if missing. */
  projectTypes?: ProjectType[];
  prio: Prio;
  /** Not rated if missing. */
  complexity?: Complexity;
  title: string;
  description: string;
  config: Record<string, unknown>;
}

/** Parsed `config.json`. */
export interface Config {
  rules: Record<string, RuleConfig>;
  /** Module paths of user-provided rules (see ADR-003). */
  pluginRules?: string[];
  /** Optional limit of stored runs; by default every run is kept. */
  retention?: { maxRunsPerProject: number };
  /** Tolerances of the built-in variant (ADR-008); missing values are 0. */
  scoring?: { infoTolerance?: number; optionalTolerance?: number };
}

/** Reference to the repository under evaluation. */
export interface RepoRef {
  platform: Platform;
  /** GitHub owner, or GitLab namespace (may contain sub groups). */
  owner: string;
  repo: string;
  npmPackage?: string;
  /** How the project is used (`repos.json` -> `type`). */
  projectType?: ProjectType;
  /** Rule ids switched off for this repository (`repos.json` -> `disabledRules`). */
  disabledRules?: string[];
}

/**
 * Platform abstraction passed to rules. Concrete providers (GitHub, GitLab) extend this
 * interface with normalized accessors; rules never talk to an HTTP client directly.
 */
export interface Provider {
  readonly platform: Platform;
}

/** Injectable environment for rules (clock, network); defaults are used when omitted. */
export interface Services {
  now?: () => Date;
  fetch?: typeof fetch;
  /** Time limit of one request of a rule; default `DEFAULT_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** Resolves a host name to IP addresses (used for SSRF protection in rule19). */
  resolveHost?: (host: string) => Promise<string[]>;
}

/** Everything a rule needs to evaluate one repository. */
export interface RuleContext<P extends Provider = Provider> {
  repo: RepoRef;
  provider: P;
  services?: Services;
}

/** Why a rule came to its result, shown next to it (ADR-003). */
export interface RuleReason {
  /** English text; shown if there is no translation, for example for plugin rules. */
  text: string;
  /** Key below `reason` in the UI texts, filled with `params`. */
  key?: string;
  params?: Record<string, string | number>;
}

/** What a rule may return instead of a boolean, to explain its result. */
export interface RuleOutcome {
  /** `true` = requirement met. */
  result: boolean;
  reason?: RuleReason;
}

/** Result of one rule for one repository. */
export interface RuleResult {
  /** Rule id, e.g. `rule5`. */
  id: string;
  title: string;
  description: string;
  prio: Prio;
  /** `true` = requirement met. */
  result: boolean;
  /** Set when the rule could not be determined; `result` is then `false`. */
  error?: string;
  /** Why the rule came to its result, if it says so. */
  reason?: RuleReason;
}

/**
 * A rule implementation. Built-in rules and user plugin rules share this interface.
 */
export interface Rule<P extends Provider = Provider> {
  /** Rule id, must match a key in `config.rules`, e.g. `rule5`. */
  id: string;
  /** Platforms the rule can be evaluated on. */
  platforms: Platform[];
  /**
   * Optional precondition for conditional (prio 0) rules. When it resolves to `false`
   * the rule is skipped without a result.
   */
  precondition?(ctx: RuleContext<P>, config: RuleConfig): Promise<boolean>;
  /**
   * Evaluates the rule.
   * @returns `true` if the requirement is met, or an outcome that also gives the reason.
   * @throws NotDeterminableError when the outcome cannot be determined.
   */
  run(ctx: RuleContext<P>, config: RuleConfig): Promise<boolean | RuleOutcome>;
}
