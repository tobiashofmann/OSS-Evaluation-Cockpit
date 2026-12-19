// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { HttpError } from '../core/errors';
import { withOriginGuard } from './origin';
import { withTimeout } from './timeout';

/** A parsed HTTP response. */
export interface HttpResponse<T = unknown> {
  status: number;
  data: T;
  headers: Headers;
}

/** Options of {@link HttpClient}. */
export interface HttpClientOptions {
  /** API base URL without trailing slash. */
  baseUrl: string;
  /** Headers sent with every request (auth, accept). */
  headers?: Record<string, string>;
  /** `fetch` implementation; injectable for tests. */
  fetch?: typeof fetch;
  /** Time limit of one attempt in ms; waiting for a rate limit does not count. Default `DEFAULT_TIMEOUT_MS`. */
  timeoutMs?: number;
  /** Retries on rate limiting (HTTP 429 or GitHub 403 with exhausted quota). Default 3. */
  maxRetries?: number;
  /** Longest wait for one retry in ms; a longer required wait fails with HTTP 429. Default 60000. */
  maxWaitMs?: number;
  /** Sleep function; injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
}

/** Redirects followed for one GET request. */
const MAX_REDIRECTS = 5;

/** Query parameters; `undefined` values are dropped. */
export type Query = Record<string, string | number | boolean | undefined>;

/**
 * Small JSON-over-HTTP client with rate-limit retry and pagination, shared by the GitHub and
 * GitLab providers. Non-2xx responses throw {@link HttpError}.
 */
export class HttpClient {
  private readonly doFetch: typeof fetch;
  private readonly maxRetries: number;
  private readonly maxWaitMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: HttpClientOptions) {
    this.doFetch = withOriginGuard(withTimeout(opts.fetch ?? fetch, opts.timeoutMs), opts.baseUrl);
    this.maxRetries = opts.maxRetries ?? 3;
    this.maxWaitMs = opts.maxWaitMs ?? 60000;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /**
   * Builds the absolute URL for a path and query.
   * @param path API path starting with `/` (or an absolute URL, which is returned as is; requests to another origin
   * than `baseUrl` are refused when sent)
   * @param query query parameters
   */
  url(path: string, query: Query = {}): string {
    const u = new URL(path.startsWith('http') ? path : this.opts.baseUrl + path);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) u.searchParams.set(k, String(v));
    return u.toString();
  }

  /**
   * Sends a request, retrying when rate limited.
   * @param method HTTP method
   * @param path API path or absolute URL
   * @param query query parameters
   * @param body JSON body for POST requests
   * @returns the response; `data` is parsed JSON, or text if the body is not JSON
   * @throws HttpError for non-2xx responses, and with status 503 if the host cannot be reached
   */
  async request<T = unknown>(method: string, path: string, query: Query = {}, body?: unknown): Promise<HttpResponse<T>> {
    let url = this.url(path, query);
    for (let attempt = 0, redirects = 0; ; ) {
      const res = await this.send(url, {
        method,
        // Followed here: `fetch` would forward the token header to another origin.
        redirect: 'manual',
        headers: { ...this.opts.headers, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res.ok) {
        const text = await res.text();
        let data: unknown = text;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          /* keep text */
        }
        return { status: res.status, data: data as T, headers: res.headers };
      }
      const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
      if (location !== null && method === 'GET' && redirects < MAX_REDIRECTS) {
        redirects++;
        url = new URL(location, url).toString();
        continue;
      }
      const wait = this.rateLimitWait(res);
      if (wait !== undefined) {
        if (wait > this.maxWaitMs || attempt >= this.maxRetries) throw new HttpError(429, `Rate limited on ${url}`);
        await this.sleep(wait);
        attempt++;
        continue;
      }
      throw new HttpError(res.status, `HTTP ${res.status} for ${method} ${url}`);
    }
  }

  /**
   * Sends one attempt. A failed connection becomes an {@link HttpError}, like in the GitHub client, so one unreachable
   * host fails its own rules or project and not the whole run.
   */
  private async send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.doFetch(url, init);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const cause = (e as { cause?: { code?: string; message?: string } } | null)?.cause;
      const reason = cause?.code ?? cause?.message ?? (e instanceof Error ? e.message : String(e));
      throw new HttpError(503, `Network error for ${init.method} ${url}: ${reason}`);
    }
  }

  /**
   * GET request returning parsed JSON.
   * @param path API path or absolute URL
   * @param query query parameters
   */
  get<T = unknown>(path: string, query: Query = {}): Promise<HttpResponse<T>> {
    return this.request<T>('GET', path, query);
  }

  /**
   * GET a list endpoint and follow all pages (GitLab `x-next-page`, GitHub `Link: rel="next"`).
   * @param path API path
   * @param query query parameters; `per_page=100` is added
   * @param maxPages safety limit
   * @param pick extracts the items from a page body (default: body is the array)
   */
  async getAll<T>(path: string, query: Query = {}, maxPages = 100, pick: (d: unknown) => T[] = (d) => d as T[]): Promise<T[]> {
    const all: T[] = [];
    let next: string | undefined = this.url(path, { per_page: 100, ...query });
    for (let i = 0; next && i < maxPages; i++) {
      const res: HttpResponse = await this.get(next);
      all.push(...pick(res.data));
      next = this.nextUrl(res.headers, next);
    }
    return all;
  }

  private nextUrl(headers: Headers, current: string): string | undefined {
    const np = headers.get('x-next-page');
    if (np) {
      const u = new URL(current);
      u.searchParams.set('page', np);
      return u.toString();
    }
    const link = headers.get('link');
    const m = link?.match(/<([^>]+)>;\s*rel="next"/);
    return m?.[1];
  }

  /** @returns ms to wait if the response signals rate limiting, else `undefined` */
  private rateLimitWait(res: Response): number | undefined {
    const retryAfter = res.headers.get('retry-after');
    if (res.status === 429 || (res.status === 403 && retryAfter)) {
      const s = Number(retryAfter);
      return Number.isFinite(s) && retryAfter ? s * 1000 : 1000;
    }
    if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
      const reset = Number(res.headers.get('x-ratelimit-reset'));
      return Number.isFinite(reset) && reset > 0 ? Math.max(0, reset * 1000 - Date.now()) + 1000 : 60000;
    }
    return undefined;
  }
}
