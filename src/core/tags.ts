// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { Status } from './status';

/**
 * A tag: starts with a letter or digit, then letters, digits, spaces and `. _ & + -`, at most 40 characters. No `/`, so
 * a tag can be part of a route. Kept in step with `config/repos.schema.json`.
 */
export const TAG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._&+-]{0,39}$/u;
/** Most tags a project may carry. */
export const MAX_TAGS_PER_PROJECT = 10;

/**
 * Whether a value is a valid tag.
 * @param value any value
 */
export function isTag(value: unknown): value is string {
  return typeof value === 'string' && TAG_PATTERN.test(value) && value.trim() === value;
}

/**
 * Cleans a tag list from user input: trims, collapses inner whitespace and drops duplicates (ignoring case; the first
 * spelling wins). Empty entries are dropped.
 * @param value the list from a request body
 * @returns the clean list, or `undefined` if it is not a list of valid tags or has too many tags
 */
export function normalizeTags(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return undefined;
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if (!isTag(tag)) return undefined;
    if (!out.some((t) => sameTag(t, tag))) out.push(tag);
  }
  return out.length > MAX_TAGS_PER_PROJECT ? undefined : out;
}

/**
 * Whether two tags are the same tag (case is ignored).
 * @param a tag
 * @param b tag
 */
export function sameTag(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0;
}

/**
 * The spelling under which a tag is already used, so "frontend" joins an existing "Frontend".
 * @param known tags in use
 * @param tag new tag
 * @returns the existing spelling, or `tag` itself
 */
export function canonicalTag(known: Iterable<string>, tag: string): string {
  for (const k of known) if (sameTag(k, tag)) return k;
  return tag;
}

/** Severity of a status for the roll-up: higher is worse; `none` is handled separately. */
const SEVERITY: Record<Exclude<Status, 'none'>, number> = { green: 0, blue: 1, yellow: 2, red: 3 };

/**
 * Overall status of a group of projects (ADR-008): the worst status of the tested projects wins (Failed, Conditional,
 * Passed with Notes, Passed). Projects that were not tested do not change it; the group is `none` only if no project
 * was tested.
 * @param statuses status of each project
 */
export function aggregateStatus(statuses: Iterable<Status>): Status {
  let worst: Status = 'none';
  for (const s of statuses) {
    if (s === 'none') continue;
    if (worst === 'none' || SEVERITY[s] > SEVERITY[worst]) worst = s;
  }
  return worst;
}

/**
 * Number of projects per status.
 * @param statuses status of each project
 */
export function countStatuses(statuses: Iterable<Status>): Record<Status, number> {
  const counts: Record<Status, number> = { green: 0, blue: 0, yellow: 0, red: 0, none: 0 };
  for (const s of statuses) counts[s]++;
  return counts;
}

/** What the roll-up needs of a project. */
export interface TaggedProject {
  id: string;
  status: Status;
  tags?: string[];
}

/** One tag with its projects and their overall status. */
export interface TagSummary {
  tag: string;
  /** Ids of the projects that carry the tag, in input order. */
  projectIds: string[];
  status: Status;
  /** Number of projects per status. */
  statusCounts: Record<Status, number>;
}

/**
 * All tags in use with their overall status, sorted by name.
 * @param projects projects with status and tags (for example `index.json`)
 */
export function summarizeTags(projects: readonly TaggedProject[]): TagSummary[] {
  const byTag = new Map<string, TaggedProject[]>();
  for (const p of projects) {
    for (const tag of p.tags ?? []) {
      const key = canonicalTag(byTag.keys(), tag);
      byTag.set(key, [...(byTag.get(key) ?? []), p]);
    }
  }
  return [...byTag]
    .map(([tag, list]) => {
      const statuses = list.map((p) => p.status);
      return { tag, projectIds: list.map((p) => p.id), status: aggregateStatus(statuses), statusCounts: countStatuses(statuses) };
    })
    .sort((a, b) => a.tag.localeCompare(b.tag));
}

/**
 * Whether a project carries a tag (case is ignored).
 * @param project project with optional tags
 * @param tag tag to look for
 */
export function hasTag(project: { tags?: string[] }, tag: string): boolean {
  return (project.tags ?? []).some((t) => sameTag(t, tag));
}

/**
 * All tags in use, sorted by name and without duplicates.
 * @param projects projects with optional tags
 */
export function allTags(projects: readonly { tags?: string[] }[]): string[] {
  const out: string[] = [];
  for (const p of projects) for (const t of p.tags ?? []) if (!out.some((x) => sameTag(x, t))) out.push(t);
  return out.sort((a, b) => a.localeCompare(b));
}
