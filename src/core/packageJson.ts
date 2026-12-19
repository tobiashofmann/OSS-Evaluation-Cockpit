// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { ProjectType } from './projectTypes';
import { projectId } from './results';
import { parseRepoUrl } from './repoUrl';
import type { ParsedRepo, RepoUrlError } from './repoUrl';
import { TAG_PATTERN } from './tags';

/**
 * The dependency fields of a `package.json`, in the order that decides the kind of a package listed in several of
 * them. `bundleDependencies` only names packages of `dependencies`, so it adds nothing (ADR-007).
 */
export const DEPENDENCY_KINDS = ['dependencies', 'optionalDependencies', 'peerDependencies', 'devDependencies'] as const;
/** One dependency field. */
export type DependencyKind = (typeof DEPENDENCY_KINDS)[number];
/** Most dependencies one import may resolve. */
export const MAX_DEPENDENCIES = 1000;
/** An npm package name (scoped or not; old packages may contain capitals). */
export const NPM_NAME_PATTERN = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;

/** One entry of a dependency field. */
export interface Dependency {
  name: string;
  /** Version range or other spec, as written in the file. */
  spec: string;
  kind: DependencyKind;
}

/** What the import needs of a `package.json`. */
export interface Manifest {
  /** `name` of the package, if it has one. */
  name?: string;
  dependencies: Dependency[];
}

/** Why a file cannot be used. */
export type ManifestError = 'invalid-json' | 'not-object' | 'no-dependencies' | 'too-many';

/**
 * Reads the dependencies of a `package.json`. A package listed in several fields is kept once, with the kind that comes
 * first in {@link DEPENDENCY_KINDS}.
 * @param text file content
 */
export function parsePackageJson(text: string): Manifest | { error: ManifestError } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'invalid-json' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { error: 'not-object' };
  const record = data as Record<string, unknown>;
  const seen = new Set<string>();
  const dependencies: Dependency[] = [];
  for (const kind of DEPENDENCY_KINDS) {
    const field = record[kind];
    if (typeof field !== 'object' || field === null || Array.isArray(field)) continue;
    for (const [name, spec] of Object.entries(field)) {
      if (seen.has(name) || typeof spec !== 'string' || !NPM_NAME_PATTERN.test(name)) continue;
      seen.add(name);
      dependencies.push({ name, spec, kind });
    }
  }
  if (!dependencies.length) return { error: 'no-dependencies' };
  if (dependencies.length > MAX_DEPENDENCIES) return { error: 'too-many' };
  return { name: typeof record.name === 'string' && record.name.trim() ? record.name.trim() : undefined, dependencies };
}

/** How a dependency spec points to its code. */
export type SpecTarget =
  | { type: 'registry'; package: string }
  | { type: 'git'; url: string }
  | { type: 'local' }
  | { type: 'tarball' };

/**
 * Classifies the spec of a dependency: a registry package (also an `npm:` alias), a Git repository, a local path
 * (`file:`, `link:`, `workspace:` …) or a tarball URL.
 * @param name dependency name
 * @param spec version range or other spec
 */
export function classifySpec(name: string, spec: string): SpecTarget {
  const s = spec.trim();
  if (/^npm:/i.test(s)) {
    const target = s.slice(4);
    const at = target.lastIndexOf('@');
    return { type: 'registry', package: at > 0 ? target.slice(0, at) : target };
  }
  if (/^(file|link|workspace|portal|patch|exec):/i.test(s) || /^(\.{1,2}|~)?\//.test(s)) return { type: 'local' };
  if (/^(github|gitlab|bitbucket|gist):/i.test(s) || /^git(\+[a-z]+)?:/i.test(s) || /^git@/i.test(s) || /^ssh:/i.test(s)) return { type: 'git', url: s };
  if (/^https?:\/\//i.test(s)) return /\.(tgz|tar\.gz|tar)(\?|#|$)/i.test(s) ? { type: 'tarball' } : { type: 'git', url: s };
  // `owner/repo` and `owner/repo#ref` are GitHub shorthands.
  if (/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+(#.*)?$/.test(s)) return { type: 'git', url: `github:${s}` };
  return { type: 'registry', package: name };
}

/**
 * Turns a repository reference from a `package.json` (the `repository` field or a Git spec) into a repository.
 * Understands `git+https://…`, `git://…`, `git@host:o/r.git`, `ssh://git@host/o/r`, `github:o/r`, `gitlab:o/r` and the
 * bare GitHub shorthand `o/r`; a `#ref` is ignored.
 * @param value a string, or an object with `url`
 * @returns the repository, or why it is not one
 */
export function repoFromReference(value: unknown): ParsedRepo | { error: RepoUrlError | 'missing' } {
  const raw = typeof value === 'string' ? value : typeof (value as { url?: unknown } | null)?.url === 'string' ? (value as { url: string }).url : undefined;
  if (!raw?.trim()) return { error: 'missing' };
  let u = raw.trim().replace(/#.*$/, '');
  const short = u.match(/^(github|gitlab|bitbucket):(.+)$/i);
  if (short) u = `https://${short[1]!.toLowerCase()}.${short[1]!.toLowerCase() === 'bitbucket' ? 'org' : 'com'}/${short[2]}`;
  else if (/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/.test(u)) u = `https://github.com/${u}`;
  u = u.replace(/^git\+/i, '').replace(/^git@([^:]+):/i, 'https://$1/').replace(/^ssh:\/\/git@/i, 'https://').replace(/^git:\/\//i, 'https://');
  return parseRepoUrl(u);
}

/**
 * A tag suggested for the projects of a package: the package name without `@`, a scope separated by `-`, characters a
 * tag does not allow replaced by `-`, at most 40 characters.
 * @param name package name, e.g. `@sap/my-app`
 * @returns the tag (e.g. `sap-my-app`), or `undefined` if nothing usable remains
 */
export function tagFromPackageName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const tag = name.replace(/^@/, '').replace(/[^\p{L}\p{N} ._&+-]+/gu, '-').replace(/-{2,}/g, '-').replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 40).replace(/[\s._&+-]+$/u, '');
  return TAG_PATTERN.test(tag) ? tag : undefined;
}

/**
 * The project type suggested for a kind of dependency: development dependencies are tooling, all others are delivered
 * with the product (component).
 * @param kind dependency field
 */
export function defaultProjectType(kind: DependencyKind): ProjectType {
  return kind === 'devDependencies' ? 'tooling' : 'component';
}

/** Why a dependency cannot become a project. */
export type UnresolvedReason = 'local' | 'tarball' | 'not-found' | 'no-repository' | 'unsupported-host' | 'invalid' | 'unreachable';

/**
 * A dependency with the repository it was resolved to, or the reason it was not. `registryName` is the package in the
 * npm registry: the real name behind an `npm:` alias, and missing for a Git spec, which has no registry package.
 */
export type ResolvedDependency = Dependency & ({ repo: ParsedRepo; registryName?: string } | { reason: UnresolvedReason });

/** One project the import can add: a repository with all packages of the file that live in it. */
export interface ImportCandidate {
  /** Project id (`host__owner__repo`). */
  id: string;
  url: string;
  platform: ParsedRepo['platform'];
  owner: string;
  repo: string;
  /** Kind of the first package in {@link DEPENDENCY_KINDS} order; decides the group and the suggested type. */
  kind: DependencyKind;
  /** Packages of the file in this repository. */
  packages: { name: string; kind: DependencyKind }[];
  /**
   * Registry package used for the npm checks (rules 17, 43, 48): the one named like the repository, else the first;
   * missing if all packages come from Git specs.
   */
  npmPackage?: string;
}

/**
 * Groups resolved dependencies by repository, so a monorepo with several packages becomes one project.
 * @param resolved resolved dependencies
 * @returns the projects (ordered by kind, then id) and the dependencies that cannot become projects
 */
export function groupByRepository(resolved: readonly ResolvedDependency[]): { projects: ImportCandidate[]; unresolved: (Dependency & { reason: UnresolvedReason })[] } {
  const byId = new Map<string, { repo: ParsedRepo; deps: (Dependency & { registryName?: string })[] }>();
  const unresolved: (Dependency & { reason: UnresolvedReason })[] = [];
  for (const d of resolved) {
    if ('reason' in d) {
      unresolved.push({ name: d.name, spec: d.spec, kind: d.kind, reason: d.reason });
      continue;
    }
    const id = projectId(d.repo.host, d.repo.owner, d.repo.repo);
    const entry = byId.get(id) ?? { repo: d.repo, deps: [] };
    entry.deps.push({ name: d.name, spec: d.spec, kind: d.kind, registryName: d.registryName });
    byId.set(id, entry);
  }
  const order = (k: DependencyKind): number => DEPENDENCY_KINDS.indexOf(k);
  const projects = [...byId].map(([id, { repo, deps }]): ImportCandidate => {
    const sorted = [...deps].sort((a, b) => order(a.kind) - order(b.kind) || a.name.localeCompare(b.name));
    const registry = sorted.map((p) => p.registryName).filter((n): n is string => n !== undefined);
    const npmPackage = registry.find((n) => n.replace(/^@[^/]+\//, '').toLowerCase() === repo.repo.toLowerCase()) ?? registry[0];
    return {
      id, url: `${repo.baseUrl}/${repo.owner}/${repo.repo}`, platform: repo.platform, owner: repo.owner, repo: repo.repo,
      kind: sorted[0]!.kind, packages: sorted.map((p) => ({ name: p.name, kind: p.kind })), ...(npmPackage ? { npmPackage } : {}),
    };
  });
  projects.sort((a, b) => order(a.kind) - order(b.kind) || a.id.localeCompare(b.id));
  return { projects, unresolved };
}
