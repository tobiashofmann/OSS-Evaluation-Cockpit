// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/**
 * Software bill of materials (SBOM) of this repository, see ADR-010.
 *
 * `npm sbom` describes the full installed tree (development SBOM, without repeated entries). The production SBOM is that document reduced to the
 * packages the released product needs, determined from `package-lock.json`. `npm sbom --omit dev` is not used because
 * it can silently leave out production packages.
 */
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

/** Which SBOM: the released product, or everything used to develop it. */
export type SbomScope = 'production' | 'development';
/** SBOM standard as named by `npm sbom --sbom-format`. */
export type SbomFormat = 'cyclonedx' | 'spdx';

/** The parts of a `package-lock.json` entry that are needed. */
export interface LockPackage {
  /** Set for aliases and the root entry; otherwise the name follows from the path. */
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

/** A `package-lock.json` (lockfile version 2 or 3). */
export interface Lockfile {
  packages: Record<string, LockPackage>;
}

/** The packages of the released product, as `name@version`. */
export interface ProductionPackages {
  /** Every package of the production dependency tree, including optional ones. */
  all: Set<string>;
  /** Packages that must be installed; platform-specific optional packages are not in here. */
  required: Set<string>;
  /** The direct `dependencies` of the project. */
  direct: Set<string>;
}

/** The parts of a CycloneDX document that are filtered; other fields are kept as they are. */
export interface CycloneDxDocument {
  metadata: { component: { 'bom-ref': string } };
  components: { 'bom-ref': string }[];
  dependencies: { ref: string; dependsOn: string[] }[];
}

/** The parts of an SPDX document that are filtered; other fields are kept as they are. */
export interface SpdxDocument {
  documentDescribes: string[];
  packages: { SPDXID: string; name: string; versionInfo: string }[];
  relationships: { spdxElementId: string; relatedSpdxElement: string; relationshipType: string }[];
}

/** Runs `npm` with the given arguments and returns its standard output. */
export type NpmRunner = (args: string[], cwd: string) => Promise<string>;

const FILE_SUFFIX: Record<SbomFormat, string> = { cyclonedx: 'cdx.json', spdx: 'spdx.json' };

/**
 * Finds the lockfile entry a dependency resolves to, searching `node_modules` upwards like Node does.
 * @param packages lockfile entries by path
 * @param from path of the depending package, `''` for the project itself
 * @param name dependency name
 * @returns the path of the entry, or `undefined` if it is not in the lockfile
 */
function resolveEntry(packages: Lockfile['packages'], from: string, name: string): string | undefined {
  let base = from;
  for (;;) {
    const candidate = base ? `${base}/node_modules/${name}` : `node_modules/${name}`;
    if (packages[candidate]) return candidate;
    if (!base) return undefined;
    base = base.slice(0, Math.max(base.lastIndexOf('/node_modules/'), 0));
  }
}

/** `name@version` of a lockfile entry. */
function packageKey(path: string, entry: LockPackage): string {
  const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  return `${name}@${entry.version}`;
}

/** The dependencies of an entry that are needed at run time; optional peer dependencies are not followed. */
function runtimeEdges(entry: LockPackage): { name: string; optional: boolean }[] {
  const optional = Object.keys(entry.optionalDependencies ?? {});
  const peers = Object.keys(entry.peerDependencies ?? {}).filter((name) => !entry.peerDependenciesMeta?.[name]?.optional);
  const required = [...Object.keys(entry.dependencies ?? {}), ...peers].filter((name) => !optional.includes(name));
  return [...required.map((name) => ({ name, optional: false })), ...optional.map((name) => ({ name, optional: true }))];
}

/**
 * Determines the packages of the released product: everything reachable from the project's `dependencies`.
 * @param lock parsed `package-lock.json`
 * @returns all, required and direct production packages
 * @throws Error if a required dependency is missing in the lockfile
 */
export function productionPackages(lock: Lockfile): ProductionPackages {
  const root = lock.packages[''];
  if (!root) throw new Error('package-lock.json has no root package entry');
  const result: ProductionPackages = { all: new Set(), required: new Set(), direct: new Set() };
  const seen = new Map<string, boolean>(); // path -> already visited as required
  const queue = runtimeEdges({ dependencies: root.dependencies, optionalDependencies: root.optionalDependencies }).map((edge) => ({ ...edge, from: '', direct: true }));
  for (let i = 0; i < queue.length; i++) {
    const { from, name, optional, direct } = queue[i]!;
    const path = resolveEntry(lock.packages, from, name);
    if (!path) {
      if (optional) continue;
      throw new Error(`Dependency "${name}" of "${from || 'the project'}" is missing in package-lock.json`);
    }
    const entry = lock.packages[path]!;
    const key = packageKey(path, entry);
    result.all.add(key);
    if (!optional) result.required.add(key);
    if (direct) result.direct.add(key);
    // Visit again if a package first seen as optional turns out to be required.
    if (seen.get(path) === true || (seen.has(path) && optional)) continue;
    seen.set(path, !optional);
    for (const edge of runtimeEdges(entry)) queue.push({ ...edge, optional: optional || edge.optional, from: path, direct: false });
  }
  return result;
}

/** The items without those whose key appeared before. */
function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(key(item)) && seen.add(key(item)));
}

/**
 * Removes repeated entries: npm 10 lists a package once per installation path under the same `bom-ref`.
 * @param doc CycloneDX document written by `npm sbom`
 * @returns a new document with one component and one dependency entry per `bom-ref`
 */
export function dedupeCycloneDx<T extends CycloneDxDocument>(doc: T): T {
  const edges = new Map<string, Set<string>>();
  for (const d of doc.dependencies) edges.set(d.ref, new Set([...(edges.get(d.ref) ?? []), ...d.dependsOn]));
  return {
    ...doc,
    components: uniqueBy(doc.components, (c) => c['bom-ref']),
    dependencies: uniqueBy(doc.dependencies, (d) => d.ref).map((d) => ({ ...d, dependsOn: [...edges.get(d.ref)!] })),
  };
}

/**
 * Removes repeated packages (same `SPDXID`) and repeated relationships.
 * @param doc SPDX document written by `npm sbom`
 * @returns a new document
 */
export function dedupeSpdx<T extends SpdxDocument>(doc: T): T {
  return {
    ...doc,
    packages: uniqueBy(doc.packages, (p) => p.SPDXID),
    relationships: uniqueBy(doc.relationships, (r) => `${r.spdxElementId} ${r.relationshipType} ${r.relatedSpdxElement}`),
  };
}

/** Fails if a required production package is not described by the full SBOM. */
function assertComplete(found: ReadonlySet<string>, production: ProductionPackages): void {
  const missing = [...production.required].filter((key) => !found.has(key)).sort();
  if (missing.length > 0) throw new Error(`The SBOM is incomplete, run "npm ci" and try again. Missing: ${missing.join(', ')}`);
}

/**
 * Reduces a full CycloneDX SBOM to the production packages.
 * @param doc document written by `npm sbom` for the whole tree
 * @param production packages to keep
 * @returns a new document
 * @throws Error if a required production package is missing in the document
 */
export function filterCycloneDx<T extends CycloneDxDocument>(doc: T, production: ProductionPackages): T {
  const components = doc.components.filter((c) => production.all.has(c['bom-ref']));
  const kept = new Set(components.map((c) => c['bom-ref']));
  assertComplete(kept, production);
  const root = doc.metadata.component['bom-ref'];
  const dependencies = doc.dependencies
    .filter((d) => d.ref === root || kept.has(d.ref))
    .map((d) => ({ ...d, dependsOn: d.dependsOn.filter((ref) => (d.ref === root ? production.direct : kept).has(ref)) }));
  return { ...doc, components, dependencies };
}

/**
 * Reduces a full SPDX SBOM to the production packages.
 * @param doc document written by `npm sbom` for the whole tree
 * @param production packages to keep
 * @returns a new document
 * @throws Error if a required production package is missing in the document
 */
export function filterSpdx<T extends SpdxDocument>(doc: T, production: ProductionPackages): T {
  const roots = new Set(doc.documentDescribes);
  const key = (p: SpdxDocument['packages'][number]): string => `${p.name}@${p.versionInfo}`;
  const packages = doc.packages.filter((p) => roots.has(p.SPDXID) || production.all.has(key(p)));
  assertComplete(new Set(packages.map(key)), production);
  const ids = new Map(packages.map((p) => [p.SPDXID, key(p)]));
  const known = (id: string): boolean => id === 'SPDXRef-DOCUMENT' || ids.has(id);
  const relationships = doc.relationships.filter(
    (r) =>
      known(r.spdxElementId) &&
      known(r.relatedSpdxElement) &&
      r.relationshipType !== 'DEV_DEPENDENCY_OF' &&
      // "X is a dependency of the project" only holds for the direct production dependencies.
      (!roots.has(r.relatedSpdxElement) || r.spdxElementId === 'SPDXRef-DOCUMENT' || production.direct.has(ids.get(r.spdxElementId) ?? '')),
  );
  return { ...doc, packages, relationships };
}

const execFileAsync = promisify(execFile);

/** Runs the npm that started the script, or `npm` from the path. */
export const runNpm: NpmRunner = async (args, cwd) => {
  const cli = process.env.npm_execpath;
  const options = { cwd, maxBuffer: 64 * 1024 * 1024 };
  const { stdout } = cli ? await execFileAsync(process.execPath, [cli, ...args], options) : await execFileAsync('npm', args, options);
  return stdout;
};

/** Options of {@link generateSboms}. */
export interface SbomOptions {
  /** Project directory with `package-lock.json` and installed `node_modules`. */
  root: string;
  /** Output directory, created if needed. */
  outDir: string;
  scopes: readonly SbomScope[];
  formats?: readonly SbomFormat[];
  npm?: NpmRunner;
}

/** A written SBOM file. */
export interface SbomFile {
  path: string;
  scope: SbomScope;
  format: SbomFormat;
  /** Number of listed dependencies (without the project itself). */
  packages: number;
}

/**
 * Writes the SBOM files `sbom-<scope>.<cdx|spdx>.json`.
 * @param opts directories, scopes, formats (default: both) and injectable npm runner
 * @returns the written files
 * @throws Error if npm fails or the production SBOM would be incomplete
 */
export async function generateSboms(opts: SbomOptions): Promise<SbomFile[]> {
  const npm = opts.npm ?? runNpm;
  const production = opts.scopes.includes('production')
    ? productionPackages(JSON.parse(await readFile(join(opts.root, 'package-lock.json'), 'utf8')) as Lockfile)
    : undefined;
  await mkdir(opts.outDir, { recursive: true });
  const files: SbomFile[] = [];
  for (const format of opts.formats ?? (['cyclonedx', 'spdx'] as const)) {
    // `--include` overrides an `omit` from the environment (for example NODE_ENV=production).
    const output = JSON.parse(await npm(['sbom', '--sbom-format', format, '--sbom-type', 'application', '--include', 'dev', '--include', 'optional', '--include', 'peer'], opts.root)) as unknown;
    const full = format === 'cyclonedx' ? dedupeCycloneDx(output as CycloneDxDocument) : dedupeSpdx(output as SpdxDocument);
    for (const scope of opts.scopes) {
      let doc: CycloneDxDocument | SpdxDocument = full;
      if (scope === 'production') doc = format === 'cyclonedx' ? filterCycloneDx(full as CycloneDxDocument, production!) : filterSpdx(full as SpdxDocument, production!);
      const path = join(opts.outDir, `sbom-${scope}.${FILE_SUFFIX[format]}`);
      await writeFile(path, `${JSON.stringify(doc, null, 2)}\n`);
      const packages = format === 'cyclonedx' ? (doc as CycloneDxDocument).components.length : (doc as SpdxDocument).packages.length - (doc as SpdxDocument).documentDescribes.length;
      files.push({ path, scope, format, packages });
    }
  }
  return files;
}

/**
 * Maps the command line argument to the scopes to generate.
 * @param arg `production`, `development` or nothing for both
 * @throws Error for any other value
 */
export function parseScopes(arg: string | undefined): SbomScope[] {
  if (arg === undefined) return ['production', 'development'];
  if (arg === 'production' || arg === 'development') return [arg];
  throw new Error(`Unknown SBOM scope "${arg}", use "production" or "development"`);
}
