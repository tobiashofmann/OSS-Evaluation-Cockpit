// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError } from '../core/errors';

/**
 * Wraps `fetch` of an API client, which sends a token with every request: only the origin of the API is allowed, so a
 * link in an answer (next page, redirect) cannot send the token somewhere else (ADR-014).
 * @param doFetch fetch implementation
 * @param apiBaseUrl base URL of the API
 * @returns a `fetch` that rejects other origins before anything is sent
 * @throws HttpError (from the returned function) for another origin
 */
export function withOriginGuard(doFetch: typeof fetch, apiBaseUrl: string): typeof fetch {
  const allowed = new URL(apiBaseUrl).origin;
  return async (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.origin !== allowed) throw new HttpError(502, `Refused to send a request with a token to ${url.origin}; the API is ${allowed}`);
    return doFetch(input, init);
  };
}
