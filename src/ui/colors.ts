// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/** Chart colors, taken from the status aliases of `styles.css` (docs/UI-DESIGN.md). */
import type { Status } from '../core/status';
import type { Prio } from '../core/types';

/** Color of each evaluation status. */
export const STATUS_COLORS: Readonly<Record<Status, string>> = {
  green: 'var(--st-green)', blue: 'var(--st-blue)', yellow: 'var(--st-yellow)', red: 'var(--st-red)', none: 'var(--st-none)',
};

/** Color of each check type (0 = no traffic light, 1 = mandatory, 2 = optional, 3 = informative). */
export const PRIO_COLORS: Readonly<Record<Prio, string>> = { 0: 'var(--st-none)', 1: 'var(--st-red)', 2: 'var(--st-yellow)', 3: 'var(--st-blue)' };
