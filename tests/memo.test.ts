// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { GitHubProvider, githubClient } from '../src/providers/github';
import { GitLabProvider, gitlabClient } from '../src/providers/gitlab';
import { createMemo } from '../src/providers/memo';
import type { RepoProvider } from '../src/providers/types';

describe('request cache', () => {
  it('loads each key once, also for callers that ask at the same time', async () => {
    const once = createMemo();
    let loads = 0;
    const load = async () => ++loads;
    expect(await Promise.all([once('a', load), once('a', load)])).toEqual([1, 1]);
    expect(await once('a', load)).toBe(1);
    expect(await once('b', load)).toBe(2);
  });
  it('forgets a failed load, so the next caller tries again', async () => {
    const once = createMemo();
    let loads = 0;
    const load = async () => {
      if (++loads === 1) throw new Error('temporary');
      return 'ok';
    };
    await expect(once('a', load)).rejects.toThrow('temporary');
    expect(await once('a', load)).toBe('ok');
    expect(loads).toBe(2);
  });
});

describe('shared provider requests', () => {
  /** A `fetch` that records the paths and answers every request with an empty object or list. */
  const recording = (paths: string[], status: () => number = () => 200): typeof fetch => async (input) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    paths.push(url.pathname);
    const list = /(branches|releases|alerts|tree|contributors)$/.test(url.pathname);
    return new Response(JSON.stringify(list ? [] : {}), { status: status(), headers: { 'content-type': 'application/json' } });
  };
  const providers = (paths: string[], status?: () => number): [string, RepoProvider][] => [
    ['github', new GitHubProvider('o', 'r', githubClient(undefined, 'https://github.com', { throttle: false, fetch: recording(paths, status) }))],
    ['gitlab', new GitLabProvider('o', 'r', gitlabClient(undefined, 'https://gitlab.com', { fetch: recording(paths, status) }))],
  ];

  it('are sent once per repository on both platforms', async () => {
    const calls = ['getProject', 'listBranches', 'listReleases', 'getCommunityHealth', 'listContributors', 'getPagesUrl'] as const;
    for (const platform of [0, 1]) {
      const paths: string[] = [];
      const [name, provider] = providers(paths)[platform]!;
      for (const call of calls) await provider[call]();
      const first = paths.length;
      for (const call of calls) await Promise.all([provider[call](), provider[call]()]);
      expect(paths.length, name).toBe(first);
    }
  });
  it('are sent once for the alerts on GitHub', async () => {
    const paths: string[] = [];
    const [, provider] = providers(paths)[0]!;
    await Promise.all([provider.getAlertCounts(), provider.getAlertCounts()]);
    await provider.getAlertCounts();
    expect(paths).toEqual(['/repos/o/r/dependabot/alerts']);
  });
  it('are tried again after a failure', async () => {
    for (const platform of [0, 1]) {
      let status = 500;
      const [name, provider] = providers([], () => status)[platform]!;
      await expect(provider.listBranches(), name).rejects.toMatchObject({ status: 500 });
      await expect(provider.getProject(), name).rejects.toMatchObject({ status: 500 });
      status = 200;
      expect(await provider.listBranches(), name).toEqual([]);
      await expect(provider.getProject(), name).resolves.toBeDefined();
    }
  });
});
