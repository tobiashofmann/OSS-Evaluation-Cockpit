// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError, RequestTimeoutError } from '../core/errors';
import type { RepoProvider } from './types';

/** Outcome of the pre-check for one repository. */
export type PrecheckResult = { ok: true } | { ok: false; reason: string; /** HTTP status of the failed request. */ status: number };

/**
 * Fetches the project object once (it is cached in the provider) before any rule runs.
 * A 404 means the project does not exist or is not accessible, so all its rules are skipped
 * and the reason is logged once instead of once per rule.
 * @param provider repository provider
 * @returns `ok: false` with a reason on HTTP errors
 */
export async function precheck(provider: RepoProvider): Promise<PrecheckResult> {
  try {
    await provider.getProject();
    return { ok: true };
  } catch (e) {
    if (e instanceof RequestTimeoutError) return { ok: false, reason: `Project could not be read. ${e.message}`, status: e.status };
    if (e instanceof HttpError) {
      return { ok: false, reason: e.status === 404 ? 'Project not found or no access (404)' : `Project could not be read (HTTP ${e.status})`, status: e.status };
    }
    throw e;
  }
}
