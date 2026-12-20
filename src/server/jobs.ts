// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { randomUUID } from 'node:crypto';
import type { Progress } from '../cli/evaluate';
import type { Status } from '../core/status';

/** State of an evaluation job as returned by the API. */
export interface Job {
  id: string;
  status: 'running' | 'done' | 'failed';
  /** What is running, e.g. the variant name. */
  label: string;
  progress: Progress | null;
  error?: string;
  startedAt: string;
  finishedAt?: string;
  /** Number of results per status, filled when the job is done. */
  summary?: Partial<Record<Status, number>>;
  /** Ids of the evaluated projects. */
  projectIds: string[];
}

/** Handle given to the job body to report progress and results. */
export interface JobReporter {
  progress(p: Progress): void;
  result(projectId: string, status: Status): void;
}

/** How many jobs stay available for polling. */
const MAX_JOBS = 10;

/**
 * Runs one evaluation job at a time (they all write the same result files) and keeps the latest finished ones for polling.
 */
export class JobManager {
  private readonly jobs = new Map<string, Job>();
  private current?: Job;

  /**
   * Starts a job in the background.
   * @param label what is running
   * @param body the work; throw to mark the job as failed
   * @returns the job, or `undefined` if another job is still running
   */
  start(label: string, body: (reporter: JobReporter) => Promise<void>): Job | undefined {
    if (this.isRunning()) return undefined;
    const job: Job = { id: randomUUID(), status: 'running', label, progress: null, startedAt: new Date().toISOString(), projectIds: [] };
    const counts: Partial<Record<Status, number>> = {};
    this.jobs.set(job.id, job);
    // A Map keeps the insertion order, so the first key is the oldest job.
    if (this.jobs.size > MAX_JOBS) this.jobs.delete(this.jobs.keys().next().value!);
    this.current = job;
    void body({
      progress: (p) => {
        job.progress = p;
      },
      result: (projectId, status) => {
        job.projectIds.push(projectId);
        counts[status] = (counts[status] ?? 0) + 1;
      },
    })
      .then(() => {
        job.status = 'done';
        job.summary = counts;
      })
      .catch((e: unknown) => {
        job.status = 'failed';
        job.error = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        job.finishedAt = new Date().toISOString();
      });
    return job;
  }

  /** Whether a job is running, so that it still reads and writes the project and result files. */
  isRunning(): boolean {
    return this.current?.status === 'running';
  }

  /** The job with the given id. */
  get(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  /** The running job, or the most recent one. */
  latest(): Job | undefined {
    return this.current;
  }
}
