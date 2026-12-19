// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { normalizeRepoUrl, npmDownloads, npmPackument } from '../src/providers/npm';
import { checkWebsite, guardedLookup, isPrivateIp, normalizeUrl } from '../src/providers/website';

const res = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });
const pub = async () => ['93.184.216.34'];
const opts = { timeoutMs: 1000, maxRedirects: 2, resolveHost: pub };

describe('isPrivateIp / normalizeUrl', () => {
  it('flags loopback, private and link-local ranges', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.1.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '::ffff:a00:1', '::ffff:7f00:1', '::7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', '2001:db8::1', 'fc00::1', 'ff02::1', '100.64.0.1', '224.0.0.1', '240.0.0.1', '255.255.255.255', '192.0.2.1', '198.18.0.1', 'nonsense']) {
      expect(isPrivateIp(ip), ip).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1', '::ffff:808:808']) expect(isPrivateIp(ip), ip).toBe(false);
  });
  it('adds https and allows only http(s)', () => {
    expect(normalizeUrl('example.com')?.href).toBe('https://example.com/');
    expect(normalizeUrl('ftp://example.com')).toBeNull();
    expect(normalizeUrl('http://')).toBeNull();
  });
});

describe('checkWebsite', () => {
  it('accepts 2xx and falls back to GET on 405', async () => {
    const methods: string[] = [];
    const f = (async (_u: unknown, init?: RequestInit) => (methods.push(init!.method!), init!.method === 'HEAD' ? res(405) : res(200))) as unknown as typeof fetch;
    expect(await checkWebsite('example.com', { ...opts, fetch: f })).toBe(true);
    expect(methods).toEqual(['HEAD', 'GET']);
  });
  it('follows redirects up to the limit and re-checks the target host', async () => {
    const f = (async (u: URL) => (u.pathname === '/' ? res(302, { location: '/a' }) : u.pathname === '/a' ? res(301, { location: '/b' }) : res(200))) as unknown as typeof fetch;
    expect(await checkWebsite('https://e.example/', { ...opts, fetch: f })).toBe(true);
    expect(await checkWebsite('https://e.example/', { ...opts, maxRedirects: 1, fetch: f })).toBe(false);
    const toPrivate = (async (u: URL) => (u.hostname === 'e.example' ? res(302, { location: 'http://internal.example/' }) : res(200))) as unknown as typeof fetch;
    const resolve = async (h: string) => (h === 'internal.example' ? ['192.168.0.1'] : ['93.184.216.34']);
    expect(await checkWebsite('https://e.example/', { ...opts, resolveHost: resolve, fetch: toPrivate })).toBe(false);
  });
  it('fails on 3xx without Location, 4xx/5xx, bad URL, DNS failure and network errors (after one retry)', async () => {
    expect(await checkWebsite('https://e.example', { ...opts, fetch: (async () => res(301)) as unknown as typeof fetch })).toBe(false);
    expect(await checkWebsite('https://e.example', { ...opts, fetch: (async () => res(404)) as unknown as typeof fetch })).toBe(false);
    expect(await checkWebsite('ftp://x', { ...opts })).toBe(false);
    expect(await checkWebsite('https://e.example', { ...opts, resolveHost: async () => { throw new Error('dns'); } })).toBe(false);
    let calls = 0;
    const boom = (async () => { calls++; throw new Error('net'); }) as unknown as typeof fetch;
    expect(await checkWebsite('https://e.example', { ...opts, fetch: boom })).toBe(false);
    expect(calls).toBe(2);
    expect(await checkWebsite('http://127.0.0.1/', { ...opts, fetch: (async () => res(200)) as unknown as typeof fetch })).toBe(false);
  });
});

describe('npm helpers', () => {
  it('normalizes repository URLs', () => {
    expect(normalizeRepoUrl('git+https://github.com/O/R.git')).toBe('github.com/o/r');
    expect(normalizeRepoUrl('git@gitlab.com:g/s/p.git')).toBe('gitlab.com/g/s/p');
    expect(normalizeRepoUrl('github:o/r')).toBe('github.com/o/r');
    expect(normalizeRepoUrl('git://github.com/o/r')).toBe('github.com/o/r');
    expect(normalizeRepoUrl(undefined)).toBeUndefined();
    expect(normalizeRepoUrl('not a url')).toBeUndefined();
  });
  it('reads downloads and repository (string or object)', async () => {
    const f = (async (u: string) => new Response(JSON.stringify(String(u).includes('api.npmjs') ? { downloads: 7 } : { repository: 'github:o/r' }))) as unknown as typeof fetch;
    expect(await npmDownloads('p', 'last-year', f)).toBe(7);
    expect((await npmPackument('p', f)).repositoryUrl).toBe('github:o/r');
  });
  it('reads latest version, its license, publication time and deprecation', async () => {
    const doc = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
    const full = {
      repository: { url: 'git+https://github.com/o/r.git' }, license: 'ISC', 'dist-tags': { latest: '2.0.0' },
      time: { created: '2023-01-01T00:00:00Z', modified: '2026-02-01T00:00:00Z', '1.0.0': '2024-01-01T00:00:00Z', '2.0.0': '2026-01-01T00:00:00Z' },
      versions: { '1.0.0': { license: 'ISC' }, '2.0.0': { license: { type: 'MIT' }, deprecated: 'use q' } },
    };
    expect(await npmPackument('p', doc(full))).toEqual({
      repositoryUrl: 'git+https://github.com/o/r.git', latest: '2.0.0', license: 'MIT', latestPublishedAt: '2026-01-01T00:00:00Z', deprecated: 'use q',
      versionDates: [{ version: '1.0.0', publishedAt: '2024-01-01T00:00:00Z', prerelease: false }, { version: '2.0.0', publishedAt: '2026-01-01T00:00:00Z', prerelease: false }],
    });
    const old = await npmPackument('p', doc({ ...full, versions: { '2.0.0': { deprecated: '' } } }));
    expect([old.license, old.deprecated]).toEqual(['ISC', undefined]);
    expect(await npmPackument('p', doc({}))).toEqual({ repositoryUrl: undefined, latest: undefined, license: undefined, latestPublishedAt: undefined, deprecated: undefined, versionDates: [] });
    expect((await npmPackument('p', doc({ license: ' ' }))).license).toBeUndefined();
  });
  it('lists only versions that still exist and marks pre-releases', async () => {
    const doc = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
    const res = await npmPackument('p', doc({
      time: { created: 'c', '1.0.0': '2026-01-01T00:00:00Z', '1.1.0-beta.1': '2026-02-01T00:00:00Z', '0.9.0': '2025-01-01T00:00:00Z' },
      versions: { '1.0.0': {}, '1.1.0-beta.1': {} },
    }));
    expect(res.versionDates).toEqual([
      { version: '1.0.0', publishedAt: '2026-01-01T00:00:00Z', prerelease: false },
      { version: '1.1.0-beta.1', publishedAt: '2026-02-01T00:00:00Z', prerelease: true },
    ]);
  });
});

describe('guardedLookup (connect-time pinning)', () => {
  const look = (host: string, all = false) =>
    new Promise<unknown>((resolve) => (guardedLookup as unknown as (h: string, o: object, cb: (e: Error | null, a?: unknown, f?: number) => void) => void)(host, { all }, (e, a) => resolve(e ? e.message : a)));
  it('resolves public addresses and blocks private ones at connect time', async () => {
    expect(await look('localhost')).toMatch(/Blocked/);
    expect(await look('127.0.0.1', true)).toMatch(/Blocked/);
    expect(await look('1.1.1.1')).toBe('1.1.1.1');
    expect(await look('8.8.8.8', true)).toEqual([{ address: '8.8.8.8', family: 4 }]);
    expect(await look('does-not-exist.invalid')).toMatch(/ENOTFOUND|EAI_AGAIN|getaddrinfo/);
  });
});
