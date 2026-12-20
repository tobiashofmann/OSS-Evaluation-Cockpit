// Copyright 2026 Tobias Hofmann
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Job } from '../src/server/jobs';
import { ApiError, api, detectCapabilities } from '../src/ui/api';
import { dataVersion } from '../src/ui/data';
import { activeJob, dismissJob, initFlavor, resumeJob, startEvaluation, startEvaluationAndWait, testProjects, toast, toasts, useFlavor } from '../src/ui/state';

vi.mock('../src/ui/api', async (original) => ({ ...(await original<typeof import('../src/ui/api')>()), api: { evaluate: vi.fn(), job: vi.fn(), currentJob: vi.fn() }, detectCapabilities: vi.fn() }));

const job = (id: string, status: Job['status']): Job => ({ id, status, label: 'L', progress: null, startedAt: 's', projectIds: [] });

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(api.job).mockReset();
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe('flavor', () => {
  it('is read-only until the server was detected', async () => {
    const { canWrite, flavor, ready } = useFlavor();
    expect([canWrite.value, flavor.value, ready.value]).toEqual([false, 'static', false]);
    vi.mocked(detectCapabilities).mockResolvedValue({ write: true, flavor: 'server' });
    await initFlavor();
    expect([canWrite.value, flavor.value, ready.value]).toEqual([true, 'server', true]);
  });
});

describe('toasts', () => {
  it('disappear after their display time', () => {
    toast('a');
    toast('b', 'error', 10_000);
    expect(toasts.value.map((t) => [t.text, t.kind])).toEqual([['a', 'info'], ['b', 'error']]);
    vi.advanceTimersByTime(3200);
    expect(toasts.value.map((t) => t.text)).toEqual(['b']);
    vi.advanceTimersByTime(10_000);
    expect(toasts.value).toEqual([]);
  });
});

describe('test several projects', () => {
  it('runs one job per variant, one after the other, and counts the tested projects', async () => {
    vi.mocked(api.evaluate).mockReset().mockResolvedValueOnce(job('a', 'running')).mockResolvedValueOnce(job('b', 'running'));
    vi.mocked(api.job).mockResolvedValueOnce(job('a', 'done')).mockResolvedValueOnce(job('b', 'done'));
    const result = await testProjects([{ id: 'p1', variantId: 'strict' }, { id: 'p2' }, { id: 'p3', variantId: 'strict' }], [{ id: 'default' }, { id: 'strict' }]);
    expect(result).toEqual({ tested: 3 });
    expect(vi.mocked(api.evaluate).mock.calls.map(([body]) => body)).toEqual([{ projectIds: ['p1', 'p3'], variantId: 'strict' }, { projectIds: ['p2'], variantId: 'default' }]);
  });
  it('stops at a failed job and reports its error', async () => {
    vi.mocked(api.evaluate).mockReset().mockResolvedValue(job('c', 'running'));
    vi.mocked(api.job).mockResolvedValueOnce({ ...job('c', 'failed'), error: 'boom' });
    expect(await testProjects([{ id: 'p1', variantId: 'gone' }, { id: 'p2', variantId: 'default' }], [{ id: 'default' }])).toEqual({ tested: 0, error: 'boom' });
    expect(api.evaluate).toHaveBeenCalledTimes(1);
  });
});

describe('evaluation job', () => {
  it('shows the started job, polls until it ends and then reloads the data', async () => {
    vi.mocked(api.evaluate).mockResolvedValue(job('1', 'running'));
    vi.mocked(api.job).mockResolvedValueOnce(job('1', 'running')).mockResolvedValueOnce(job('1', 'done'));
    const version = dataVersion.value;
    const finished = vi.fn();
    await startEvaluation({ variantId: 'default' }, finished);
    expect([activeJob.job?.status, activeJob.dismissed]).toEqual(['running', false]);
    expect(finished).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(finished).toHaveBeenCalledWith(job('1', 'done'));
    expect(dataVersion.value).toBe(version + 1);
    dismissJob();
    expect(activeJob.dismissed).toBe(true);
  });
  it('asks again after a failed poll', async () => {
    vi.mocked(api.evaluate).mockResolvedValue(job('2', 'running'));
    vi.mocked(api.job).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(job('2', 'failed'));
    const result = startEvaluationAndWait({});
    await vi.advanceTimersByTimeAsync(1500);
    expect((await result).status).toBe('failed');
  });
  it('ends a job the server does not know anymore as failed', async () => {
    vi.mocked(api.evaluate).mockResolvedValue(job('5', 'running'));
    vi.mocked(api.job).mockRejectedValue(new ApiError(404, 'job-not-found', 'lost'));
    expect(await startEvaluationAndWait({})).toMatchObject({ id: '5', status: 'failed', error: 'lost' });
    expect(activeJob.job?.status).toBe('failed');
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.job).toHaveBeenCalledTimes(1);
  });
  it('passes on a refused start', async () => {
    vi.mocked(api.evaluate).mockRejectedValue(new Error('busy'));
    await expect(startEvaluationAndWait({})).rejects.toThrow('busy');
  });
  it('picks up a running job after a reload, and ignores a finished one or no server', async () => {
    activeJob.job = null;
    vi.mocked(api.currentJob).mockResolvedValueOnce({ job: job('3', 'done') }).mockRejectedValueOnce(new Error('no server'));
    await resumeJob();
    await resumeJob();
    expect(activeJob.job).toBeNull();
    vi.mocked(api.currentJob).mockResolvedValueOnce({ job: job('4', 'running') });
    vi.mocked(api.job).mockResolvedValue(job('4', 'done'));
    await resumeJob();
    await vi.advanceTimersByTimeAsync(0);
    expect(activeJob.job).toEqual(job('4', 'done'));
  });
});
