// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { lookup } from 'node:dns';
import { lookup as lookupPromise } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { Agent, fetch as undiciFetch } from 'undici';

/** Options of {@link checkWebsite}. */
export interface WebsiteOptions {
  timeoutMs: number;
  maxRedirects: number;
  /** Custom fetch (tests). The default fetch pins every connection to a vetted public IP. */
  fetch?: typeof fetch;
  /** Resolves a host to IP addresses for the pre-check; defaults to the system resolver. */
  resolveHost?: (host: string) => Promise<string[]>;
}

/**
 * Tells whether an IP address is NOT a public unicast address (SSRF target): loopback, private,
 * link-local, carrier-grade NAT, multicast, reserved, documentation, and transition ranges
 * (IPv4-mapped/compatible, NAT64, 6to4, Teredo) are all rejected. Unparseable input is unsafe.
 * @param ip IPv4 or IPv6 address
 */
export function isPrivateIp(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return true;
  const addr = ipaddr.process(ip); // unwraps IPv4-mapped (::ffff:a.b.c.d and hex form)
  if (addr.kind() === 'ipv4') return addr.range() !== 'unicast';
  const first = (addr as ipaddr.IPv6).parts[0] ?? 0;
  // Only global unicast 2000::/3 can be public; transition ranges that embed IPv4 report other range names.
  return !(first >= 0x2000 && first <= 0x3fff && addr.range() === 'unicast');
}

/**
 * `dns.lookup` replacement that refuses to connect to non-public addresses. Because undici calls it
 * when opening the socket, the address that was checked is the address that is used (no DNS rebinding window).
 */
export const guardedLookup: typeof lookup = ((host: string, options: unknown, cb: unknown) => {
  const callback = (typeof options === 'function' ? options : cb) as (err: Error | null, address?: unknown, family?: number) => void;
  const opts = (typeof options === 'object' && options !== null ? options : {}) as { all?: boolean };
  lookup(host, { all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses as { address: string; family: number }[];
    if (list.length === 0 || list.some((a) => isPrivateIp(a.address))) return callback(new Error(`Blocked non-public address for ${host}`));
    if (opts.all) return callback(null, list);
    return callback(null, list[0]!.address, list[0]!.family);
  });
}) as typeof lookup;

const guardedAgent = new Agent({ connect: { lookup: guardedLookup as never } });
const guardedFetch = ((url: URL | string, init?: RequestInit) =>
  undiciFetch(url as never, { ...(init as object), dispatcher: guardedAgent } as never)) as unknown as typeof fetch;

/**
 * Normalizes a user-controlled URL: adds `https://` if the scheme is missing, allows only http(s).
 * @returns the URL, or `null` if it is not acceptable
 */
export function normalizeUrl(raw: string): URL | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

async function isSafeHost(host: string, resolve: (h: string) => Promise<string[]>): Promise<boolean> {
  const bare = host.replace(/^\[|\]$/g, '');
  const ips = isIP(bare) ? [bare] : await resolve(bare).catch(() => []);
  return ips.length > 0 && ips.every((ip) => !isPrivateIp(ip));
}

/**
 * Checks that a website is reachable: final status 2xx after at most `maxRedirects` redirects
 * within the timeout. Targets in private, loopback and link-local ranges are rejected, also
 * after each redirect (SSRF protection). Uses HEAD with a GET fallback on 405/501; one retry on
 * network errors.
 * @param rawUrl URL from repository metadata (untrusted)
 * @param opts timeouts and injectable network functions
 * @returns `true` if reachable
 */
export async function checkWebsite(rawUrl: string, opts: WebsiteOptions): Promise<boolean> {
  const doFetch = opts.fetch ?? guardedFetch;
  const resolve = opts.resolveHost ?? (async (h: string) => (await lookupPromise(h, { all: true })).map((r) => r.address));
  let url = normalizeUrl(rawUrl);
  for (let hop = 0; url && hop <= opts.maxRedirects; hop++) {
    if (!(await isSafeHost(url.hostname, resolve))) return false;
    const res = await requestOnce(doFetch, url, opts.timeoutMs);
    if (!res) return false;
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return false;
      try {
        const next = new URL(loc, url);
        url = next.protocol === 'http:' || next.protocol === 'https:' ? next : null;
      } catch {
        return false;
      }
      continue;
    }
    return res.status >= 200 && res.status < 300;
  }
  return false;
}

async function requestOnce(doFetch: typeof fetch, url: URL, timeoutMs: number): Promise<Response | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let res = await doFetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 405 || res.status === 501) {
        res = await doFetch(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
        void res.body?.cancel();
      }
      return res;
    } catch {
      /* network error: retry once */
    }
  }
  return null;
}
