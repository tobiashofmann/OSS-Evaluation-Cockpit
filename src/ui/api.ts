// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import type { ProjectType } from '../core/projectTypes';
import type { Job } from '../server/jobs';
import type { AdHocVariant } from '../cli/evaluate';
import type { Variant } from '../core/variants';
import type { Dependency, ImportCandidate, UnresolvedReason } from '../core/packageJson';

/** What the page may do: the local server flavor has write access, the static flavor is read-only. */
export interface Capabilities {
  write: boolean;
  flavor: 'server' | 'static';
}

/** Error returned by the local server: HTTP status, machine-readable code and a readable message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Detects the flavor: `GET api/capabilities` answers with JSON only on the local server. Anything else (404 on GitHub
 * Pages, the HTML fallback of a dev server, a network error) means read-only.
 * @param doFetch fetch implementation (injectable for tests)
 */
export async function detectCapabilities(doFetch: typeof fetch = fetch): Promise<Capabilities> {
  try {
    const res = await doFetch('./api/capabilities', { headers: { accept: 'application/json' } });
    if (res.ok && (res.headers.get('content-type') ?? '').includes('application/json')) {
      const data = (await res.json()) as { write?: boolean };
      if (data.write === true) return { write: true, flavor: 'server' };
    }
  } catch {
    /* no server */
  }
  return { write: false, flavor: 'static' };
}

/** Translates the message of a server error code; `undefined` keeps the message of the server. */
let translate: (code: string) => string | undefined = () => undefined;

/**
 * Sets the translation of server errors that the app shows in the language of the user.
 * @param fn returns the text for an error code, or `undefined`
 */
export function setErrorTranslation(fn: (code: string) => string | undefined): void {
  translate = fn;
}

/**
 * Calls the local API.
 * @throws ApiError with the translated message, or else the message from the server
 */
export async function request<T>(method: string, path: string, body?: unknown, doFetch: typeof fetch = fetch): Promise<T> {
  const res = await doFetch(`./api${path}`, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const d = data as { error?: string; message?: string };
    const code = d.error ?? 'error';
    throw new ApiError(res.status, code, translate(code) ?? d.message ?? `Request failed (HTTP ${res.status}).`, data as Record<string, unknown>);
  }
  return data as T;
}

/** Entry of `repos.json` with its id, as listed by the API. */
export interface ProjectEntry {
  id: string;
  name: string;
  owner: string;
  repo: string;
  /** Missing only for hand-edited files that fail validation. */
  type?: ProjectType;
  platform?: 'github' | 'gitlab';
  description?: string;
  tags?: string[];
}

/** Answer of `POST /import/resolve`: importable projects (with the name of an existing one) and the rest. */
export interface ResolvedImport {
  projects: (ImportCandidate & { existing?: string })[];
  unresolved: (Dependency & { reason: UnresolvedReason })[];
}

/** One project to import. */
export interface ImportItem {
  url: string;
  type: ProjectType;
  npmPackage?: string;
}

/** Answer of `POST /import`. */
export interface ImportResult {
  added: string[];
  tagged: string[];
  skipped: { url: string; reason: string }[];
  /** The tags as written (existing spelling). */
  tags: string[];
}

/** A saved variant with its id. */
export type VariantEntry = Variant & { id: string };

/** Body of an evaluation request. */
export interface EvaluateRequest {
  projectIds?: string[];
  /** `default`, a variant id or `all`. */
  variantId?: string;
  adHoc?: AdHocVariant;
}

/** Typed wrappers for the local API; all of them need the server flavor. */
export const api = {
  projects: () => request<{ projects: ProjectEntry[] }>('GET', '/projects'),
  addProject: (body: { url: string; type: ProjectType | ''; name?: string; description?: string; tags?: string[] }) => request<ProjectEntry>('POST', '/projects', body),
  updateProject: (id: string, body: { name?: string; type?: ProjectType; description?: string; tags?: string[] }) => request<ProjectEntry>('PUT', `/projects/${id}`, body),
  tagProjects: (tag: string, projectIds: string[]) => request<{ tag: string; projects: string[] }>('POST', `/tags/${encodeURIComponent(tag)}/projects`, { projectIds }),
  untagProject: (tag: string, projectId: string) => request<{ tag: string; projects: string[] }>('DELETE', `/tags/${encodeURIComponent(tag)}/projects/${projectId}`),
  deleteTag: (tag: string) => request<{ deleted: string; projects: number }>('DELETE', `/tags/${encodeURIComponent(tag)}`),
  resolveImport: (dependencies: Dependency[]) => request<ResolvedImport>('POST', '/import/resolve', { dependencies }),
  importProjects: (projects: ImportItem[], tags: string[]) => request<ImportResult>('POST', '/import', { projects, tags }),
  deleteRun: (id: string, runId: string) => request<{ deleted: string }>('DELETE', `/projects/${id}/runs/${runId}`),
  saveNotes: (id: string, markdown: string) => request<{ saved: boolean; length: number }>('PUT', `/projects/${id}/notes`, { markdown }),
  deleteProject: (id: string) => request<{ deleted: string; deletedRuns: number }>('DELETE', `/projects/${id}`),
  variants: () => request<{ variants: VariantEntry[] }>('GET', '/variants'),
  createVariant: (body: Partial<Variant> & { name: string; relabelRun?: { projectId: string; at: string } }) => request<VariantEntry>('POST', '/variants', body),
  updateVariant: (id: string, body: Partial<Variant>) => request<VariantEntry>('PUT', `/variants/${id}`, body),
  deleteVariant: (id: string) => request<{ deleted: string }>('DELETE', `/variants/${id}`),
  linkProject: (variantId: string, projectId: string) => request<{ id: string; projects: string[] }>('POST', `/variants/${variantId}/projects`, { projectId }),
  unlinkProject: (variantId: string, projectId: string) => request<{ id: string; projects: string[] }>('DELETE', `/variants/${variantId}/projects/${projectId}`),
  evaluate: (body: EvaluateRequest) => request<Job>('POST', '/evaluate', body),
  job: (id: string) => request<Job>('GET', `/jobs/${id}`),
  currentJob: () => request<{ job: Job | null }>('GET', '/jobs/current'),
};
