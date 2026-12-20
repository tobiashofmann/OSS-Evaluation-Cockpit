// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { computed, reactive, ref } from 'vue';
import type { ComputedRef } from 'vue';
import type { Job } from '../server/jobs';
import { ApiError, api, detectCapabilities } from './api';
import type { Capabilities, EvaluateRequest } from './api';
import { invalidateData } from './data';
import { groupProjectsByVariant, knownVariantIds } from './logic';

const capabilities = ref<Capabilities>({ write: false, flavor: 'static' });
const ready = ref(false);

/** Detects the flavor once at start-up; pages use {@link useFlavor} afterwards. */
export async function initFlavor(): Promise<void> {
  capabilities.value = await detectCapabilities();
  ready.value = true;
}

/** Reactive flavor information. `canWrite` is true only with the local server. */
export function useFlavor(): { canWrite: ComputedRef<boolean>; flavor: ComputedRef<Capabilities['flavor']>; ready: typeof ready } {
  return { canWrite: computed(() => capabilities.value.write), flavor: computed(() => capabilities.value.flavor), ready };
}

// ---- toasts
/** A short confirmation shown at the bottom of the page. */
export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}
export const toasts = ref<Toast[]>([]);
let toastId = 0;

/**
 * Shows a toast for a few seconds.
 * @param text message
 * @param kind visual style
 * @param ms display time
 */
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 3200): void {
  const item: Toast = { id: ++toastId, text, kind };
  toasts.value.push(item);
  setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== item.id);
  }, ms);
}

// ---- evaluation job shown in the global strip
/** The job strip state: the running job, or the last finished one until the user closes the strip. */
export const activeJob = reactive<{ job: Job | null; dismissed: boolean }>({ job: null, dismissed: true });
let poller: ReturnType<typeof setTimeout> | undefined;

/**
 * Asks for the state of a job until it has finished. A failed request is repeated, but a server that does not know the
 * job (it was restarted) will never report its end, so the job counts as failed.
 */
async function poll(started: Job, onFinish: (job: Job) => void): Promise<void> {
  let job: Job;
  try {
    job = await api.job(started.id);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) {
      poller = setTimeout(() => void poll(started, onFinish), 1500);
      return;
    }
    job = { ...started, status: 'failed', error: e.message };
  }
  activeJob.job = job;
  if (job.status === 'running') {
    poller = setTimeout(() => void poll(started, onFinish), 600);
    return;
  }
  invalidateData();
  onFinish(job);
}

/**
 * Starts an evaluation on the local server and tracks it in the global strip. Result files are reloaded when it ends.
 * @param body what to evaluate
 * @param onFinish called with the finished job (done or failed)
 * @returns the started job
 * @throws ApiError if the server refuses (for example another job is running)
 */
export async function startEvaluation(body: EvaluateRequest, onFinish: (job: Job) => void = () => undefined): Promise<Job> {
  const job = await api.evaluate(body);
  activeJob.job = job;
  activeJob.dismissed = false;
  if (poller) clearTimeout(poller);
  void poll(job, onFinish);
  return job;
}

/**
 * Like {@link startEvaluation}, but resolves only once the job has finished (done or failed), so callers can run
 * several evaluations one after another (the server allows only one job at a time).
 * @param body what to evaluate
 * @returns the finished job
 * @throws ApiError if the server refuses to start the job
 */
export function startEvaluationAndWait(body: EvaluateRequest): Promise<Job> {
  return new Promise((resolve, reject) => {
    startEvaluation(body, resolve).catch(reject);
  });
}

/** Outcome of {@link testProjects}. */
export interface TestProjectsResult {
  /** Projects whose job finished. */
  tested: number;
  /** Error of the job that failed; the remaining groups were not started. */
  error?: string;
}

/**
 * Tests several projects ("Test All"): each reuses the variant of its latest run (the built-in variant if it was never
 * tested or its latest run was an ad hoc selection). Projects are grouped by variant and run one group after another.
 * @param projects projects with the variant of their latest run
 * @param variants known variants; `undefined` if they could not be loaded
 * @throws ApiError if the server refuses to start a job
 */
export async function testProjects(projects: readonly { id: string; variantId?: string }[], variants: readonly { id: string }[] | undefined): Promise<TestProjectsResult> {
  let tested = 0;
  for (const [variantId, projectIds] of groupProjectsByVariant(projects, knownVariantIds(variants))) {
    const job = await startEvaluationAndWait({ projectIds, variantId });
    if (job.status === 'failed') return { tested, error: job.error ?? '' };
    tested += projectIds.length;
  }
  return { tested };
}

/** Picks up a job that is already running (for example after a page reload). */
export async function resumeJob(): Promise<void> {
  try {
    const { job } = await api.currentJob();
    if (job?.status === 'running') {
      activeJob.job = job;
      activeJob.dismissed = false;
      void poll(job, () => undefined);
    }
  } catch {
    /* no server */
  }
}

/** Hides the job strip. */
export function dismissJob(): void {
  activeJob.dismissed = true;
}
