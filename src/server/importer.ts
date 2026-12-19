// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
/** Resolves the dependencies of a `package.json` to repositories through the npm registry (ADR-007). */
import { PUBLIC_HOSTS } from '../core/hosts';
import { DEPENDENCY_KINDS, MAX_DEPENDENCIES, NPM_NAME_PATTERN, classifySpec, groupByRepository, repoFromReference } from '../core/packageJson';
import type { Dependency, ImportCandidate, ResolvedDependency, UnresolvedReason } from '../core/packageJson';
import type { ParsedRepo } from '../core/repoUrl';

/** Time limit of one registry request. */
export const REGISTRY_TIMEOUT_MS = 15_000;
/** Registry requests running at the same time. */
export const REGISTRY_CONCURRENCY = 8;

/**
 * Checks a list of dependencies from a request body.
 * @param value the `dependencies` of the body
 * @returns the dependencies, or `undefined` if the value is not a valid list
 */
export function dependencyList(value: unknown): Dependency[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_DEPENDENCIES) return undefined;
  const out: Dependency[] = [];
  for (const d of value as Record<string, unknown>[]) {
    if (typeof d !== 'object' || d === null) return undefined;
    const { name, spec, kind } = d;
    if (typeof name !== 'string' || !NPM_NAME_PATTERN.test(name) || typeof spec !== 'string' || spec.length > 500) return undefined;
    if (!(DEPENDENCY_KINDS as readonly unknown[]).includes(kind)) return undefined;
    out.push({ name, spec, kind: kind as Dependency['kind'] });
  }
  return out;
}

/** Only github.com and gitlab.com can be added through the API (token safety, see `POST /projects`). */
const publicRepo = (repo: ParsedRepo): boolean => repo.host === PUBLIC_HOSTS[repo.platform] && repo.baseUrl.startsWith('https://');

/**
 * Resolves one dependency: a Git spec directly, a registry package through its `latest` manifest.
 * @param dep the dependency
 * @param doFetch fetch implementation
 */
export async function resolveDependency(dep: Dependency, doFetch: typeof fetch): Promise<ResolvedDependency> {
  const fail = (reason: UnresolvedReason): ResolvedDependency => ({ ...dep, reason });
  const target = classifySpec(dep.name, dep.spec);
  if (target.type === 'local' || target.type === 'tarball') return fail(target.type);
  let reference: unknown = target.type === 'git' ? target.url : undefined;
  if (target.type === 'registry') {
    if (!NPM_NAME_PATTERN.test(target.package)) return fail('invalid');
    let res: Response;
    try {
      res = await doFetch(`https://registry.npmjs.org/${encodeURIComponent(target.package)}/latest`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS) });
    } catch {
      return fail('unreachable');
    }
    if (res.status === 404) return fail('not-found');
    if (!res.ok) return fail('unreachable');
    try {
      reference = ((await res.json()) as { repository?: unknown }).repository;
    } catch {
      return fail('unreachable');
    }
  }
  const repo = repoFromReference(reference);
  if ('error' in repo) return fail(repo.error === 'missing' ? 'no-repository' : repo.error === 'unsupported' ? 'unsupported-host' : 'invalid');
  if (!publicRepo(repo)) return fail('unsupported-host');
  return target.type === 'registry' ? { ...dep, repo, registryName: target.package } : { ...dep, repo };
}

/**
 * Runs an async function over a list with a limited number of calls at the same time; results keep the input order.
 * @param items input
 * @param limit calls at the same time
 * @param fn the function
 */
export async function mapLimited<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Result of {@link resolveDependencies}: importable projects (marked if they exist already) and the rest. */
export interface ResolveResult {
  projects: (ImportCandidate & { existing?: string })[];
  unresolved: (Dependency & { reason: UnresolvedReason })[];
}

/**
 * Resolves all dependencies and groups them by repository.
 * @param deps dependencies of the file
 * @param existing names of the projects in `repos.json` by id
 * @param doFetch fetch implementation
 */
export async function resolveDependencies(deps: readonly Dependency[], existing: ReadonlyMap<string, string>, doFetch: typeof fetch): Promise<ResolveResult> {
  const resolved = await mapLimited(deps, REGISTRY_CONCURRENCY, (d) => resolveDependency(d, doFetch));
  const { projects, unresolved } = groupByRepository(resolved);
  return { projects: projects.map((p) => (existing.has(p.id) ? { ...p, existing: existing.get(p.id) } : p)), unresolved };
}
