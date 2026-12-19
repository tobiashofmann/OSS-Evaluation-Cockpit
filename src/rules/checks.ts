// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, NotDeterminableError } from '../core/errors';

/**
 * Evaluates named checks and combines them with `mode`. HTTP 401/403/429/5xx on a check make it
 * "not determinable": with `any` the other checks still count (a positive wins), with `all`
 * the rule is not determinable. HTTP 404 means "not set up".
 * @param checks check names
 * @param mode `any` or `all`
 * @param evaluate runs one check
 * @returns the combined outcome
 * @throws NotDeterminableError if the outcome depends on a check that could not be read
 */
export async function combineChecks(checks: readonly string[], mode: string, evaluate: (check: string) => Promise<boolean>): Promise<boolean> {
  const results: (boolean | Error)[] = [];
  for (const check of checks) {
    try {
      results.push(await evaluate(check));
    } catch (e) {
      if (e instanceof HttpError) results.push(e.status === 404 ? false : new NotDeterminableError(`${check}: ${e.message}`));
      else throw e;
    }
  }
  const unknown = results.find((r): r is Error => r instanceof Error);
  if (mode === 'all') {
    if (unknown) throw unknown;
    return results.every((r) => r === true);
  }
  if (results.some((r) => r === true)) return true;
  if (unknown) throw unknown;
  return false;
}
