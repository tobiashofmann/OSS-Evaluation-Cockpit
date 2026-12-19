// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dedupeCycloneDx, dedupeSpdx, filterCycloneDx, filterSpdx, generateSboms, parseScopes, productionPackages, runNpm } from '../src/cli/sbom';
import type { CycloneDxDocument, Lockfile, SpdxDocument } from '../src/cli/sbom';

/**
 * app -> web (-> shared@2 nested, peer "host", optional peer "builder", optional "native" -> "native-lib")
 * app -> @scope/api (-> shared@1)
 * dev: builder (-> shared@1), tester
 */
const lock: Lockfile = {
  packages: {
    '': { name: 'app', version: '1.0.0', dependencies: { web: '^1', '@scope/api': '^1' } },
    'node_modules/web': {
      version: '1.0.0', dependencies: { shared: '^2' }, optionalDependencies: { native: '^1', 'other-os': '^1' },
      peerDependencies: { host: '*', builder: '*' }, peerDependenciesMeta: { builder: { optional: true } },
    },
    'node_modules/web/node_modules/shared': { version: '2.0.0' },
    'node_modules/@scope/api': { version: '1.2.0', dependencies: { shared: '^1' } },
    'node_modules/shared': { version: '1.0.0' },
    'node_modules/host': { version: '3.0.0' },
    'node_modules/native': { version: '1.0.0', dependencies: { 'native-lib': '^1' } },
    'node_modules/native-lib': { version: '1.0.0' },
    'node_modules/builder': { version: '5.0.0', dependencies: { shared: '^1' } },
    'node_modules/tester': { version: '6.0.0' },
  },
};

const all = ['web@1.0.0', 'shared@2.0.0', '@scope/api@1.2.0', 'shared@1.0.0', 'host@3.0.0', 'native@1.0.0', 'native-lib@1.0.0', 'builder@5.0.0', 'tester@6.0.0'];
const refs = (keys: string[]): string[] => [...keys].sort();

const cyclone = (keys: string[] = all): CycloneDxDocument & { bomFormat: string } => ({
  bomFormat: 'CycloneDX',
  metadata: { component: { 'bom-ref': 'app@1.0.0' } },
  components: keys.map((key) => ({ 'bom-ref': key })),
  dependencies: [
    { ref: 'app@1.0.0', dependsOn: ['web@1.0.0', '@scope/api@1.2.0', 'builder@5.0.0', 'shared@1.0.0'] },
    { ref: 'web@1.0.0', dependsOn: ['shared@2.0.0', 'host@3.0.0', 'builder@5.0.0'] },
    { ref: 'builder@5.0.0', dependsOn: ['shared@1.0.0'] },
  ],
});

const id = (key: string): string => `SPDXRef-${key}`;
const rel = (a: string, relationshipType: string, b: string) => ({ spdxElementId: a, relationshipType, relatedSpdxElement: b });
const spdx = (keys: string[] = all): SpdxDocument => ({
  documentDescribes: [id('app@1.0.0')],
  packages: ['app@1.0.0', ...keys].map((key) => ({ SPDXID: id(key), name: key.slice(0, key.lastIndexOf('@')), versionInfo: key.slice(key.lastIndexOf('@') + 1) })),
  relationships: [
    rel('SPDXRef-DOCUMENT', 'DESCRIBES', id('app@1.0.0')),
    rel(id('web@1.0.0'), 'DEPENDENCY_OF', id('app@1.0.0')),
    rel(id('shared@1.0.0'), 'DEPENDENCY_OF', id('app@1.0.0')),
    rel(id('builder@5.0.0'), 'DEV_DEPENDENCY_OF', id('app@1.0.0')),
    rel(id('shared@1.0.0'), 'DEPENDENCY_OF', id('@scope/api@1.2.0')),
    rel(id('shared@1.0.0'), 'DEPENDENCY_OF', id('builder@5.0.0')),
  ],
});

describe('production packages', () => {
  it('follows dependencies, required peers and optional dependencies, resolving nested versions', () => {
    const result = productionPackages(lock);
    expect(refs([...result.all])).toEqual(refs(['web@1.0.0', 'shared@2.0.0', '@scope/api@1.2.0', 'shared@1.0.0', 'host@3.0.0', 'native@1.0.0', 'native-lib@1.0.0']));
    expect(refs([...result.direct])).toEqual(['@scope/api@1.2.0', 'web@1.0.0']);
  });

  it('does not require optional packages and their dependencies', () => {
    const { required } = productionPackages(lock);
    expect(required.has('native@1.0.0')).toBe(false);
    expect(required.has('native-lib@1.0.0')).toBe(false);
    expect(required.has('host@3.0.0')).toBe(true);
  });

  it('requires a package that is reachable both as optional and as required', () => {
    const { required } = productionPackages({
      packages: {
        '': { dependencies: { b: '1' }, optionalDependencies: { a: '1' } },
        'node_modules/a': { version: '1.0.0', dependencies: { c: '1' } },
        'node_modules/b': { version: '1.0.0', dependencies: { a: '1' } },
        'node_modules/c': { version: '1.0.0' },
      },
    });
    expect(refs([...required])).toEqual(['a@1.0.0', 'b@1.0.0', 'c@1.0.0']);
  });

  it('uses the real name of an aliased package', () => {
    const result = productionPackages({ packages: { '': { dependencies: { alias: '1' } }, 'node_modules/alias': { name: 'real', version: '2.0.0' } } });
    expect([...result.all]).toEqual(['real@2.0.0']);
  });

  it('fails for a lockfile without root or with a missing required dependency', () => {
    expect(() => productionPackages({ packages: {} })).toThrow('no root');
    expect(() => productionPackages({ packages: { '': { dependencies: { gone: '1' } } } })).toThrow('"gone"');
  });
});

describe('production SBOM filtering', () => {
  const production = productionPackages(lock);

  it('removes development packages and their edges from CycloneDX', () => {
    const doc = filterCycloneDx(cyclone(), production);
    expect(doc.bomFormat).toBe('CycloneDX');
    expect(refs(doc.components.map((c) => c['bom-ref']))).toEqual(refs([...production.all]));
    expect(doc.dependencies).toEqual([
      { ref: 'app@1.0.0', dependsOn: ['web@1.0.0', '@scope/api@1.2.0'] },
      { ref: 'web@1.0.0', dependsOn: ['shared@2.0.0', 'host@3.0.0'] },
    ]);
  });

  it('removes development packages and their relationships from SPDX', () => {
    const doc = filterSpdx(spdx(), production);
    expect(doc.packages.map((p) => p.name)).not.toContain('builder');
    expect(doc.packages.map((p) => p.name)).toContain('app');
    expect(doc.relationships).toEqual([
      rel('SPDXRef-DOCUMENT', 'DESCRIBES', id('app@1.0.0')),
      rel(id('web@1.0.0'), 'DEPENDENCY_OF', id('app@1.0.0')),
      rel(id('shared@1.0.0'), 'DEPENDENCY_OF', id('@scope/api@1.2.0')),
    ]);
  });

  it('accepts missing optional packages but fails for missing required ones', () => {
    const without = (key: string): string[] => all.filter((k) => k !== key);
    expect(() => filterCycloneDx(cyclone(without('native-lib@1.0.0')), production)).not.toThrow();
    expect(() => filterCycloneDx(cyclone(without('shared@2.0.0')), production)).toThrow('Missing: shared@2.0.0');
    expect(() => filterSpdx(spdx(without('host@3.0.0')), production)).toThrow('Missing: host@3.0.0');
  });
});

describe('repeated entries (npm 10)', () => {
  it('keeps one CycloneDX component per bom-ref and merges its dependency edges', () => {
    const doc = cyclone(['web@1.0.0', 'host@3.0.0', 'web@1.0.0']);
    doc.dependencies = [{ ref: 'web@1.0.0', dependsOn: ['host@3.0.0'] }, { ref: 'web@1.0.0', dependsOn: ['host@3.0.0', 'shared@2.0.0'] }];
    const result = dedupeCycloneDx(doc);
    expect(result.components.map((c) => c['bom-ref'])).toEqual(['web@1.0.0', 'host@3.0.0']);
    expect(result.dependencies).toEqual([{ ref: 'web@1.0.0', dependsOn: ['host@3.0.0', 'shared@2.0.0'] }]);
  });

  it('keeps one SPDX package per id and each relationship once', () => {
    const once = spdx(['web@1.0.0']);
    const twice = { ...once, packages: [...once.packages, ...once.packages], relationships: [...once.relationships, ...once.relationships] };
    expect(dedupeSpdx(twice)).toEqual(once);
  });
});

describe('SBOM generation', () => {
  /** A project folder with the fixture lockfile and a fake npm. */
  async function setup() {
    const root = await mkdtemp(join(tmpdir(), 'sbom-'));
    await writeFile(join(root, 'package-lock.json'), JSON.stringify(lock));
    const calls: string[][] = [];
    const npm = async (args: string[]): Promise<string> => {
      calls.push(args);
      return JSON.stringify(args[2] === 'cyclonedx' ? cyclone() : spdx());
    };
    return { root, outDir: join(root, 'reports', 'sbom'), npm, calls };
  }

  it('writes both formats for production and development from the full npm tree', async () => {
    const s = await setup();
    const files = await generateSboms({ ...s, scopes: ['production', 'development'] });
    expect(files.map((f) => [f.scope, f.format, f.packages])).toEqual([
      ['production', 'cyclonedx', 7], ['development', 'cyclonedx', 9], ['production', 'spdx', 7], ['development', 'spdx', 9],
    ]);
    expect(s.calls).toHaveLength(2);
    expect(s.calls[0]).toContain('--include');
    expect(s.calls[0]).not.toContain('--omit');
    const written = JSON.parse(await readFile(join(s.outDir, 'sbom-production.cdx.json'), 'utf8')) as CycloneDxDocument;
    expect(written.components).toHaveLength(7);
    await expect(readFile(join(s.outDir, 'sbom-development.spdx.json'), 'utf8')).resolves.toContain('builder');
  });

  it('needs no lockfile analysis for the development SBOM and honours the format list', async () => {
    const s = await setup();
    const files = await generateSboms({ ...s, root: join(s.root, 'no-lockfile'), scopes: ['development'], formats: ['spdx'] });
    expect(files.map((f) => f.path)).toEqual([join(s.outDir, 'sbom-development.spdx.json')]);
  });

  it('runs the real npm', async () => {
    await expect(runNpm(['--version'], process.cwd())).resolves.toMatch(/^\d+\./);
  });

  it('parses the scope argument', () => {
    expect(parseScopes(undefined)).toEqual(['production', 'development']);
    expect(parseScopes('production')).toEqual(['production']);
    expect(parseScopes('development')).toEqual(['development']);
    expect(() => parseScopes('prod')).toThrow('Unknown SBOM scope');
  });
});
