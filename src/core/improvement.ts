// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { FailedRule, RunSummary } from './results';
import type { Complexity, Prio } from './types';

/** Failed rules with the same complexity; `complexity` is missing for rules that are not rated. */
export interface ImprovementLevel {
  complexity?: Complexity;
  rules: FailedRule[];
}

/** Failed rules of one priority, of which a number has to be fulfilled. */
export interface ImprovementGroup {
  prio: Prio;
  /** How many of the failed rules have to pass; the project may choose which. */
  needed: number;
  /** Number of failed rules of the priority. */
  total: number;
  /** All failed rules of the priority by complexity, easiest first; levels without rules are left out. */
  levels: ImprovementLevel[];
}

/** What has to be done to reach a status. */
export interface ImprovementStage {
  target: 'blue' | 'green';
  groups: ImprovementGroup[];
}

const COMPLEXITY_ORDER: readonly (Complexity | undefined)[] = ['low', 'medium', 'high', undefined];

/**
 * What a yellow or red project has to do to become blue and then green, with the tolerances of the run (see
 * `computeStatus`). If the informative failures are already within the tolerance, the project gets green directly and
 * there is no blue stage.
 * @param run summary of the run
 * @param rules rule information with the complexity; a rule without one is listed last
 * @returns the stages in order, each adding to the one before; empty for other statuses
 */
export function improvementPlan(
  run: Pick<RunSummary, 'status' | 'failed' | 'optionalTolerance' | 'infoTolerance'>,
  rules: Readonly<Record<string, { complexity?: Complexity }>> = {},
): ImprovementStage[] {
  if (run.status !== 'yellow' && run.status !== 'red') return [];
  const group = (prio: Prio, tolerance: number): ImprovementGroup[] => {
    const failed = run.failed.filter((f) => f.prio === prio);
    const levels = COMPLEXITY_ORDER
      .map((complexity) => ({ complexity, rules: failed.filter((f) => rules[f.id]?.complexity === complexity) }))
      .filter((level) => level.rules.length > 0);
    const needed = failed.length - tolerance;
    return needed > 0 ? [{ prio, needed, total: failed.length, levels }] : [];
  };
  const first = [...group(1, 0), ...group(2, run.optionalTolerance ?? 0)];
  const informative = group(3, run.infoTolerance ?? 0);
  if (!first.length) return [];
  return informative.length ? [{ target: 'blue', groups: first }, { target: 'green', groups: informative }] : [{ target: 'green', groups: first }];
}
