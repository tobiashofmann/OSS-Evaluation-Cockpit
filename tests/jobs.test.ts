// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { JobManager } from '../src/server/jobs';

describe('JobManager', () => {
  it('keeps only the latest ten jobs', async () => {
    const jobs = new JobManager();
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      ids.push(jobs.start('L', async () => undefined)!.id);
      await vi.waitFor(() => expect(jobs.isRunning()).toBe(false));
    }
    expect(ids.map((id) => jobs.get(id) !== undefined)).toEqual([false, false, ...new Array<boolean>(10).fill(true)]);
    expect(jobs.latest()?.id).toBe(ids[11]);
  });
});
