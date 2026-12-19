// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Provider, Rule } from '../core/types';
import { RuleRegistry } from '../core/registry';
import { rule1 } from './rule1';
import { rule2 } from './rule2';
import { rule3 } from './rule3';
import { rule4 } from './rule4';
import { rule5 } from './rule5';
import { rule6 } from './rule6';
import { rule7 } from './rule7';
import { rule8 } from './rule8';
import { rule9 } from './rule9';
import { rule10 } from './rule10';
import { rule11 } from './rule11';
import { rule12 } from './rule12';
import { rule13 } from './rule13';
import { rule14 } from './rule14';
import { rule15 } from './rule15';
import { rule16 } from './rule16';
import { rule17 } from './rule17';
import { rule18 } from './rule18';
import { rule19 } from './rule19';
import { rule20 } from './rule20';
import { rule21 } from './rule21';
import { rule22 } from './rule22';
import { rule23 } from './rule23';
import { rule24 } from './rule24';
import { rule25 } from './rule25';
import { rule26 } from './rule26';
import { rule27 } from './rule27';
import { rule28 } from './rule28';
import { rule29 } from './rule29';
import { rule30 } from './rule30';
import { rule31 } from './rule31';
import { rule32 } from './rule32';
import { rule33 } from './rule33';
import { rule34 } from './rule34';
import { rule35 } from './rule35';
import { rule36 } from './rule36';
import { rule37 } from './rule37';
import { rule38 } from './rule38';
import { rule39 } from './rule39';
import { rule40 } from './rule40';
import { rule41 } from './rule41';
import { rule42 } from './rule42';
import { rule43 } from './rule43';
import { rule44 } from './rule44';
import { rule45 } from './rule45';
import { rule46 } from './rule46';
import { rule47 } from './rule47';
import { rule48 } from './rule48';
import { rule49 } from './rule49';

/** All built-in rules in id order. */
export const builtInRules = [
  rule1, rule2, rule3, rule4, rule5, rule6, rule7, rule8, rule9, rule10,
  rule11, rule12, rule13, rule14, rule15, rule16, rule17, rule18, rule19,
  rule20, rule21, rule22, rule23, rule24, rule25, rule26, rule27, rule28, rule29,
  rule30, rule31, rule32, rule33, rule34, rule35, rule36, rule37, rule38, rule39,
  rule40, rule41, rule42, rule43, rule44, rule45, rule46, rule47, rule48, rule49,
] as unknown as Rule<Provider>[];

/**
 * Creates a registry with all built-in rules.
 */
export function createBuiltInRegistry(): RuleRegistry {
  const registry = new RuleRegistry();
  for (const rule of builtInRules) registry.register(rule);
  return registry;
}
