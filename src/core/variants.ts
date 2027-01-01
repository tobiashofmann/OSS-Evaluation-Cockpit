// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Config, Prio, RuleConfig } from './types';
import type { TypeCounts, VariantInfo } from './results';

/** Id of the built-in variant: all rules of `config.json` with default thresholds. */
export const DEFAULT_VARIANT_ID = 'default';
/** Name of the built-in variant as stored in the result files (the app shows its own translation). */
export const DEFAULT_VARIANT_NAME = 'All Checks (Defaults)';
/** Id used for runs with modified checks that were not saved as a variant. */
export const ADHOC_VARIANT_ID = 'adhoc';
/** Name of such a run as stored in the result files. */
export const ADHOC_VARIANT_NAME = 'Ad Hoc Selection';
/**
 * Ids a saved variant must not have, because the app uses them for something else: the built-in variant, ad hoc runs,
 * a run with all variants (`--variant all`) and the page that creates a variant (`/variant/new`).
 */
export const RESERVED_VARIANT_IDS: ReadonlySet<string> = new Set([DEFAULT_VARIANT_ID, ADHOC_VARIANT_ID, 'all', 'new']);
/** Allowed variant ids (file names in `config/variants/`). */
export const VARIANT_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Override of one rule in a variant. */
export interface VariantRuleOverride {
  enabled?: boolean;
  /** Thresholds merged over `config.rules.<id>.config`. */
  config?: Record<string, unknown>;
}

/** A saved variant (`config/variants/<id>.json`). */
export interface Variant {
  name: string;
  description?: string;
  /** Informative rules allowed to fail for status green (0 = all must pass). */
  infoTolerance: number;
  /** Optional rules allowed to fail for status green or blue (0 = all must pass, ADR-008). */
  optionalTolerance: number;
  rules: Record<string, VariantRuleOverride>;
  /** Ids of linked projects. */
  projects: string[];
}

/**
 * Applies a variant to the base config. Rules without an override keep their base settings;
 * priorities, titles and descriptions always come from the base config.
 * @param config base configuration (`config.json`)
 * @param variant variant overrides
 * @returns a new config; the input is not modified
 */
export function mergeVariant(config: Config, variant: Pick<Variant, 'rules'>): Config {
  const rules: Record<string, RuleConfig> = {};
  for (const [id, base] of Object.entries(config.rules)) {
    const o = variant.rules[id];
    rules[id] = { ...base, enabled: o?.enabled ?? base.enabled, config: { ...base.config, ...(o?.config ?? {}) } };
  }
  return { ...config, rules };
}

/**
 * Counts enabled rules per type.
 * @param config effective configuration
 */
export function countByType(config: Config): TypeCounts {
  const count = (p: Prio): number => Object.values(config.rules).filter((r) => r.enabled && r.prio === p).length;
  return { mandatory: count(1), optional: count(2), informative: count(3) };
}

/**
 * The on/off state and thresholds of every rule of a configuration.
 * @param config effective configuration
 */
export function ruleSettings(config: Config): VariantInfo['rules'] {
  return Object.fromEntries(Object.entries(config.rules).map(([id, r]) => [id, { enabled: r.enabled, config: r.config }]));
}

/**
 * Tolerances of the built-in variant: `config.scoring`, missing values 0 (ADR-008).
 * @param config base configuration
 */
export function defaultTolerances(config: Config): { infoTolerance: number; optionalTolerance: number } {
  return { infoTolerance: config.scoring?.infoTolerance ?? 0, optionalTolerance: config.scoring?.optionalTolerance ?? 0 };
}

/**
 * The built-in variant: all rules of the configuration with its thresholds.
 * @param config base configuration
 */
export function builtinVariantInfo(config: Config): VariantInfo {
  return { id: DEFAULT_VARIANT_ID, name: DEFAULT_VARIANT_NAME, builtin: true, ...defaultTolerances(config), counts: countByType(config), projects: [], rules: ruleSettings(config) };
}

/**
 * Derives a variant id from a name ("Productive Use (Strict)" becomes "productive-use-strict").
 * @param name display name
 * @returns a valid id, or `undefined` if the name has no usable characters
 */
export function slugifyVariantName(name: string): string | undefined {
  const slug = name.replace(/ß/g, 'ss').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return VARIANT_ID_PATTERN.test(slug) ? slug : undefined;
}

/**
 * Builds the overrides that turn the base config into the given effective settings (only differences are stored).
 * @param base base configuration
 * @param effective rule settings chosen in the editor
 */
export function diffVariant(base: Config, effective: Record<string, { enabled: boolean; config: Record<string, unknown> }>): Record<string, VariantRuleOverride> {
  const out: Record<string, VariantRuleOverride> = {};
  for (const [id, rule] of Object.entries(base.rules)) {
    const e = effective[id];
    if (!e) continue;
    const override: VariantRuleOverride = {};
    if (e.enabled !== rule.enabled) override.enabled = e.enabled;
    const changed = Object.fromEntries(Object.entries(e.config).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(rule.config[k])));
    if (Object.keys(changed).length) override.config = changed;
    if (Object.keys(override).length) out[id] = override;
  }
  return out;
}
