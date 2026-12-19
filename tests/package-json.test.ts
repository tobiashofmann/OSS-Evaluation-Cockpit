// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { classifySpec, defaultProjectType, groupByRepository, parsePackageJson, repoFromReference, tagFromPackageName } from '../src/core/packageJson';
import type { ResolvedDependency } from '../src/core/packageJson';
import { parseRepoUrl } from '../src/core/repoUrl';
import { dependencyList, mapLimited, resolveDependency } from '../src/server/importer';

describe('reading a package.json (ADR-007)', () => {
  it('lists the dependencies of all four fields once, with the first kind', () => {
    const m = parsePackageJson(JSON.stringify({
      name: ' @sap/app ',
      dependencies: { vue: '^3', shared: '1' },
      optionalDependencies: { fsevents: '^2', shared: '1' },
      peerDependencies: { react: '*' },
      devDependencies: { vitest: '^5', 'Bad Name': '1', nonString: 1 },
      bundleDependencies: ['vue'],
    }));
    expect(m).toEqual({
      name: '@sap/app',
      dependencies: [
        { name: 'vue', spec: '^3', kind: 'dependencies' },
        { name: 'shared', spec: '1', kind: 'dependencies' },
        { name: 'fsevents', spec: '^2', kind: 'optionalDependencies' },
        { name: 'react', spec: '*', kind: 'peerDependencies' },
        { name: 'vitest', spec: '^5', kind: 'devDependencies' },
      ],
    });
  });

  it('reports files that are not JSON, not an object, without dependencies or with too many', () => {
    expect(parsePackageJson('{nope')).toEqual({ error: 'invalid-json' });
    expect(parsePackageJson('[1]')).toEqual({ error: 'not-object' });
    expect(parsePackageJson('{"name":"x","dependencies":[]}')).toEqual({ error: 'no-dependencies' });
    const many = Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`p${i}`, '1']));
    expect(parsePackageJson(JSON.stringify({ dependencies: many }))).toEqual({ error: 'too-many' });
    expect(parsePackageJson('{"dependencies":{"a":"1"}}')).toEqual({ name: undefined, dependencies: [{ name: 'a', spec: '1', kind: 'dependencies' }] });
  });

  it('classifies specs: registry, npm alias, Git, local path and tarball', () => {
    expect(classifySpec('vue', '^3.4.0')).toEqual({ type: 'registry', package: 'vue' });
    expect(classifySpec('x', 'npm:@scope/real@^1')).toEqual({ type: 'registry', package: '@scope/real' });
    expect(classifySpec('x', 'npm:real')).toEqual({ type: 'registry', package: 'real' });
    for (const git of ['github:o/r', 'git+https://github.com/o/r.git', 'git@github.com:o/r.git', 'ssh://git@gitlab.com/g/r', 'https://github.com/o/r#main']) {
      expect(classifySpec('x', git), git).toEqual({ type: 'git', url: git });
    }
    expect(classifySpec('x', 'o/r#v1')).toEqual({ type: 'git', url: 'github:o/r#v1' });
    for (const local of ['file:../lib', 'link:./x', 'workspace:*', './lib', '../lib']) expect(classifySpec('x', local).type, local).toBe('local');
    expect(classifySpec('x', 'https://example.com/x-1.0.0.tgz').type).toBe('tarball');
  });

  it('reads repository references in all common forms', () => {
    const repo = (v: unknown) => {
      const r = repoFromReference(v);
      return 'error' in r ? r.error : `${r.host}/${r.owner}/${r.repo}`;
    };
    expect(repo('git+https://github.com/UI5/webcomponents.git')).toBe('github.com/UI5/webcomponents');
    expect(repo({ type: 'git', url: 'git@github.com:vuejs/core.git', directory: 'packages/vue' })).toBe('github.com/vuejs/core');
    expect(repo('git://github.com/o/r.git')).toBe('github.com/o/r');
    expect(repo('ssh://git@gitlab.com/group/sub/r.git')).toBe('gitlab.com/group/sub/r');
    expect(repo('github:o/r#v1')).toBe('github.com/o/r');
    expect(repo('gitlab:g/r')).toBe('gitlab.com/g/r');
    expect(repo('o/r')).toBe('github.com/o/r');
    expect(repo('bitbucket:o/r')).toBe('unsupported');
    expect(repo(undefined)).toBe('missing');
    expect(repo({ url: ' ' })).toBe('missing');
  });

  it('suggests a valid tag from the package name', () => {
    expect(tagFromPackageName('@sap/my-app')).toBe('sap-my-app');
    expect(tagFromPackageName('my_app.web')).toBe('my_app.web');
    expect(tagFromPackageName(`a${'b'.repeat(50)}`)).toHaveLength(40);
    expect(tagFromPackageName('---')).toBeUndefined();
    expect(tagFromPackageName(undefined)).toBeUndefined();
  });

  it('suggests tooling for development dependencies and component for the others', () => {
    expect(defaultProjectType('devDependencies')).toBe('tooling');
    expect(defaultProjectType('dependencies')).toBe('component');
    expect(defaultProjectType('peerDependencies')).toBe('component');
    expect(defaultProjectType('optionalDependencies')).toBe('component');
  });

  it('groups packages of one repository into one project and picks the package named like the repository', () => {
    const r = (path: string) => parseRepoUrl(`https://${path}`) as Exclude<ReturnType<typeof parseRepoUrl>, { error: unknown }>;
    const resolved: ResolvedDependency[] = [
      { name: '@ui5/webcomponents-fiori', spec: '1', kind: 'devDependencies', repo: r('github.com/UI5/webcomponents'), registryName: '@ui5/webcomponents-fiori' },
      { name: '@ui5/webcomponents', spec: '1', kind: 'dependencies', repo: r('github.com/UI5/webcomponents'), registryName: '@ui5/webcomponents' },
      { name: 'vitest', spec: '1', kind: 'devDependencies', repo: r('github.com/vitest-dev/vitest'), registryName: 'vitest' },
      { name: 'local', spec: 'file:x', kind: 'dependencies', reason: 'local' },
    ];
    const { projects, unresolved } = groupByRepository(resolved);
    expect(projects.map((p) => [p.id, p.kind, p.npmPackage, p.packages.map((x) => x.name)])).toEqual([
      ['github.com__ui5__webcomponents', 'dependencies', '@ui5/webcomponents', ['@ui5/webcomponents', '@ui5/webcomponents-fiori']],
      ['github.com__vitest-dev__vitest', 'devDependencies', 'vitest', ['vitest']],
    ]);
    expect(projects[0]!.url).toBe('https://github.com/UI5/webcomponents');
    expect(unresolved).toEqual([{ name: 'local', spec: 'file:x', kind: 'dependencies', reason: 'local' }]);
  });

  it('takes the npm package from the registry name: the real package of an alias, none for Git-only repositories', () => {
    const r = (path: string) => parseRepoUrl(`https://${path}`) as Exclude<ReturnType<typeof parseRepoUrl>, { error: unknown }>;
    const { projects } = groupByRepository([
      { name: 'width-cjs', spec: 'npm:string-width@^4', kind: 'dependencies', repo: r('github.com/sindresorhus/string-width'), registryName: 'string-width' },
      { name: 'mylib', spec: 'github:me/mylib', kind: 'dependencies', repo: r('github.com/me/mylib') },
      { name: 'other', spec: 'github:me/mixed', kind: 'dependencies', repo: r('github.com/me/mixed') },
      { name: 'mixed-core', spec: '^1', kind: 'dependencies', repo: r('github.com/me/mixed'), registryName: 'mixed-core' },
    ]);
    expect(projects.map((p) => [p.repo, p.npmPackage])).toEqual([['mixed', 'mixed-core'], ['mylib', undefined], ['string-width', 'string-width']]);
    expect('npmPackage' in projects[1]!).toBe(false);
  });
});

describe('resolving dependencies through the npm registry', () => {
  const registry = (docs: Record<string, unknown>, calls: string[] = []): typeof fetch => (async (url: string) => {
    calls.push(url);
    const name = decodeURIComponent(url.replace('https://registry.npmjs.org/', '').replace(/\/latest$/, ''));
    if (name === 'down') throw new Error('offline');
    if (name === 'broken') return new Response('nope', { status: 200 });
    if (name === 'busy') return new Response('', { status: 503 });
    return name in docs ? Response.json(docs[name]) : new Response('', { status: 404 });
  }) as typeof fetch;
  const dep = (name: string, spec = '^1') => ({ name, spec, kind: 'dependencies' as const });
  const outcome = async (d: ReturnType<typeof dep>, f: typeof fetch) => {
    const r = await resolveDependency(d, f);
    return 'reason' in r ? r.reason : `${r.repo.host}/${r.repo.owner}/${r.repo.repo}`;
  };

  it('reads the repository of the latest manifest, also for scoped packages and aliases', async () => {
    const calls: string[] = [];
    const f = registry({ '@ui5/webcomponents': { repository: { url: 'git+https://github.com/UI5/webcomponents.git' } }, real: { repository: 'gitlab:g/r' } }, calls);
    expect(await outcome(dep('@ui5/webcomponents'), f)).toBe('github.com/UI5/webcomponents');
    expect(await outcome(dep('alias', 'npm:real@^2'), f)).toBe('gitlab.com/g/r');
    expect(calls).toEqual(['https://registry.npmjs.org/%40ui5%2Fwebcomponents/latest', 'https://registry.npmjs.org/real/latest']);
    expect(await resolveDependency(dep('alias', 'npm:real@^2'), f)).toMatchObject({ name: 'alias', registryName: 'real' });
  });

  it('resolves Git specs without the registry and reports everything else with a reason', async () => {
    const calls: string[] = [];
    const f = registry({ norepo: {}, enterprise: { repository: 'https://github.example.com/o/r' }, bb: { repository: 'bitbucket:o/r' }, odd: { repository: 'https://github.com/o' } }, calls);
    expect(await outcome(dep('x', 'github:o/r'), f)).toBe('github.com/o/r');
    expect('registryName' in (await resolveDependency(dep('x', 'github:o/r'), f))).toBe(false);
    expect(calls).toEqual([]);
    expect(await outcome(dep('x', 'file:../x'), f)).toBe('local');
    expect(await outcome(dep('x', 'https://e.com/x.tgz'), f)).toBe('tarball');
    expect(await outcome(dep('x', 'npm:Bad Name'), f)).toBe('invalid');
    expect(await outcome(dep('missing'), f)).toBe('not-found');
    expect(await outcome(dep('norepo'), f)).toBe('no-repository');
    expect(await outcome(dep('enterprise'), f)).toBe('unsupported-host');
    expect(await outcome(dep('bb'), f)).toBe('unsupported-host');
    expect(await outcome(dep('odd'), f)).toBe('invalid');
    expect(await outcome(dep('down'), f)).toBe('unreachable');
    expect(await outcome(dep('busy'), f)).toBe('unreachable');
    expect(await outcome(dep('broken'), f)).toBe('unreachable');
  });

  it('checks the dependency list of a request', () => {
    expect(dependencyList([dep('vue')])).toEqual([dep('vue')]);
    for (const bad of [undefined, [], [null], [{ name: 'Bad Name', spec: '1', kind: 'dependencies' }], [{ name: 'a', spec: 1, kind: 'dependencies' }], [{ name: 'a', spec: '1', kind: 'other' }], [{ name: 'a', spec: 'x'.repeat(501), kind: 'dependencies' }]]) {
      expect(dependencyList(bad), JSON.stringify(bad)?.slice(0, 60)).toBeUndefined();
    }
  });

  it('runs a limited number of calls at the same time and keeps the order', async () => {
    let running = 0;
    let most = 0;
    const out = await mapLimited([1, 2, 3, 4, 5], 2, async (n) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 5 - n));
      running--;
      return n * 10;
    });
    expect(out).toEqual([10, 20, 30, 40, 50]);
    expect(most).toBe(2);
    expect(await mapLimited([], 3, async (n) => n)).toEqual([]);
  });
});
