// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Provider, Rule } from './types';

/**
 * Registry of available rules (built-in and plugins).
 */
export class RuleRegistry {
  private readonly rules = new Map<string, Rule<Provider>>();

  /**
   * Registers a rule.
   * @param rule rule to add
   * @throws Error if a rule with the same id is already registered
   */
  register(rule: Rule<Provider>): void {
    if (this.rules.has(rule.id)) throw new Error(`Rule "${rule.id}" is already registered`);
    this.rules.set(rule.id, rule);
  }

  /**
   * Looks up a rule by id.
   * @param id rule id, e.g. `rule5`
   */
  get(id: string): Rule<Provider> | undefined {
    return this.rules.get(id);
  }

  /** All registered rules in registration order. */
  list(): Rule<Provider>[] {
    return [...this.rules.values()];
  }
}
