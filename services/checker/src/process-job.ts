import type { Transition } from './incident.js';

/** One check to run, as the scheduler puts it into the queue. */
export interface CheckJob {
  jobId: string;
  monitorId: string;
  url: string;
  expectedStatus: number;
  timeoutSeconds: number;
}

export interface CheckOutcome {
  success: boolean;
  statusCode: number | null;
  durationMs: number;
  error: string | null;
}

/** The start or end of an incident, as it travels to the notifier. */
export interface TransitionEvent {
  incidentId: string;
  monitorId: string;
  monitorName: string;
  url: string;
  kind: Transition;
  at: string;
}

export interface SavedResult {
  transition: TransitionEvent | null;
}

export interface ResultStore {
  findResult(jobId: string): Promise<SavedResult | null>;
  /** Stores at most one result per job. Returns null when the monitor is gone. */
  saveResult(job: CheckJob, outcome: CheckOutcome): Promise<SavedResult | null>;
}

export interface ProcessJobDeps {
  store: ResultStore;
  /** Rejects only when it is aborted; a failed check is an outcome. */
  check(job: CheckJob, signal?: AbortSignal): Promise<CheckOutcome>;
  publish(event: TransitionEvent): Promise<void>;
}

/**
 * Handles one delivery of a job. It rejects when the job has to be delivered
 * again, so every step can be repeated: a finished check is not run again, but
 * its transition is, because publishing may be what failed the last time.
 */
export async function processJob(
  job: CheckJob,
  { store, check, publish }: ProcessJobDeps,
  signal?: AbortSignal,
): Promise<void> {
  const saved =
    (await store.findResult(job.jobId)) ?? (await store.saveResult(job, await check(job, signal)));
  if (saved?.transition) await publish(saved.transition);
}
