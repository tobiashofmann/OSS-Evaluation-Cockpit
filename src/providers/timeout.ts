// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Time limit for API requests (ADR-012): a request that gets no complete answer in time fails with
 * {@link RequestTimeoutError}, so an evaluation cannot hang.
 */
import { RequestTimeoutError } from '../core/errors';

/** Time limit of one request attempt unless set otherwise. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** Statuses whose response must not have a body. */
const NULL_BODY_STATUS = new Set([101, 103, 204, 205, 304]);

/** Method and URL without query, for the error message. */
function describe(input: Parameters<typeof fetch>[0], init: RequestInit | undefined): string {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  return `${init?.method ?? 'GET'} ${url.origin}${url.pathname}`;
}

/**
 * Wraps `fetch` with a time limit per call. The limit covers the response headers and the whole body: the body is
 * read inside the limit, because some clients treat a broken body as an empty answer.
 * @param doFetch fetch implementation
 * @param timeoutMs time limit of one call
 * @returns a `fetch` that returns the response with the body already loaded
 * @throws RequestTimeoutError (from the returned function) when the time limit passes
 */
export function withTimeout(doFetch: typeof fetch = fetch, timeoutMs: number = DEFAULT_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const signal = init?.signal ? AbortSignal.any([init.signal, controller.signal]) : controller.signal;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new RequestTimeoutError(`No complete answer within ${timeoutMs / 1000} s: ${describe(input, init)}`);
        reject(error);
        controller.abort(error);
      }, timeoutMs);
    });
    const load = async (): Promise<Response> => {
      const response = await doFetch(input, { ...init, signal });
      const body = NULL_BODY_STATUS.has(response.status) ? null : await response.arrayBuffer();
      const loaded = new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
      Object.defineProperty(loaded, 'url', { value: response.url });
      return loaded;
    };
    try {
      return await Promise.race([load(), expired]);
    } finally {
      clearTimeout(timer);
    }
  };
}
