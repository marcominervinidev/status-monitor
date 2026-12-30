import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  processJob,
  type CheckJob,
  type CheckOutcome,
  type SavedResult,
  type TransitionEvent,
} from './process-job.js';

const job: CheckJob = {
  jobId: 'job-1',
  monitorId: 'shop',
  url: 'https://shop.example.test/',
  expectedStatus: 200,
  timeoutSeconds: 5,
};
const outcome: CheckOutcome = {
  success: false,
  statusCode: 500,
  durationMs: 12,
  error: 'unexpected status 500',
};
const opened: TransitionEvent = {
  incidentId: 'incident-1',
  monitorId: 'shop',
  monitorName: 'Shop',
  url: job.url,
  kind: 'opened',
  at: '2026-01-01T00:00:00.000Z',
};

describe('processJob', () => {
  const check = vi.fn<(job: CheckJob, signal?: AbortSignal) => Promise<CheckOutcome>>();
  const findResult = vi.fn<(jobId: string) => Promise<SavedResult | null>>();
  const saveResult = vi.fn<(job: CheckJob, outcome: CheckOutcome) => Promise<SavedResult | null>>();
  const publish = vi.fn<(event: TransitionEvent) => Promise<void>>();
  const deps = { store: { findResult, saveResult }, check, publish };

  beforeEach(() => {
    vi.resetAllMocks();
    findResult.mockResolvedValue(null);
    check.mockResolvedValue(outcome);
    saveResult.mockResolvedValue({ transition: null });
    publish.mockResolvedValue();
  });

  it('checks the target, saves the result and stays quiet without a transition', async () => {
    const { signal } = new AbortController();

    await processJob(job, deps, signal);

    expect(check).toHaveBeenCalledExactlyOnceWith(job, signal);
    expect(saveResult).toHaveBeenCalledExactlyOnceWith(job, outcome);
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes a transition after the result is saved', async () => {
    saveResult.mockResolvedValue({ transition: opened });

    await processJob(job, deps);

    expect(publish).toHaveBeenCalledExactlyOnceWith(opened);
    expect(publish).toHaveBeenCalledAfter(saveResult);
  });

  it('does not repeat a job that already has a result', async () => {
    findResult.mockResolvedValue({ transition: null });

    await processJob(job, deps);

    expect(findResult).toHaveBeenCalledWith('job-1');
    expect(check).not.toHaveBeenCalled();
    expect(saveResult).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes the transition again when the job already has a result', async () => {
    findResult.mockResolvedValue({ transition: opened });

    await processJob(job, deps);

    expect(check).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledExactlyOnceWith(opened);
  });

  it('finishes quietly when the monitor was deleted in the meantime', async () => {
    saveResult.mockResolvedValue(null);

    await expect(processJob(job, deps)).resolves.toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
  });

  // A rejected job is not acknowledged by the worker and is delivered again.
  it('fails when the result cannot be saved', async () => {
    saveResult.mockRejectedValue(new Error('database unavailable'));

    await expect(processJob(job, deps)).rejects.toThrow('database unavailable');
    expect(publish).not.toHaveBeenCalled();
  });

  it('fails when the transition cannot be published', async () => {
    saveResult.mockResolvedValue({ transition: opened });
    publish.mockRejectedValue(new Error('redis unavailable'));

    await expect(processJob(job, deps)).rejects.toThrow('redis unavailable');
  });

  it('saves nothing when the check is aborted', async () => {
    check.mockRejectedValue(new Error('aborted'));

    await expect(processJob(job, deps)).rejects.toThrow('aborted');
    expect(saveResult).not.toHaveBeenCalled();
  });
});
