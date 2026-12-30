export interface ScheduledMonitor {
  id: string;
  url: string;
  intervalSeconds: number;
  expectedStatus: number;
  timeoutSeconds: number;
  active: boolean;
  lastScheduledAt: Date | null;
}

/** One check to run, as it travels through the queue to a checker. */
export interface CheckJob {
  jobId: string;
  monitorId: string;
  url: string;
  expectedStatus: number;
  timeoutSeconds: number;
}

export interface TickOptions {
  now: Date;
  store: {
    listMonitors(): Promise<ScheduledMonitor[]>;
    markScheduled(id: string, scheduledAt: Date): Promise<void>;
  };
  queue: { enqueue(job: CheckJob): Promise<void> };
}

/** Enqueues one job for every monitor that is due and returns how many there were. */
export async function runTick({ now, store, queue }: TickOptions): Promise<number> {
  let scheduled = 0;
  for (const monitor of await store.listMonitors()) {
    const scheduledAt = dueSince(monitor, now);
    if (!scheduledAt) continue;
    // Enqueue first: if either step fails, the monitor stays due.
    await queue.enqueue(createJob(monitor));
    await store.markScheduled(monitor.id, scheduledAt);
    scheduled += 1;
  }
  return scheduled;
}

/** The moment to record as scheduled, or null when the monitor is not due. */
function dueSince(monitor: ScheduledMonitor, now: Date): Date | null {
  if (!monitor.active) return null;
  if (!monitor.lastScheduledAt) return now;
  const intervalMs = monitor.intervalSeconds * 1_000;
  const dueAt = monitor.lastScheduledAt.getTime() + intervalMs;
  const lateMs = now.getTime() - dueAt;
  if (lateMs < 0) return null;
  // Counting from the due time keeps the pace when ticks run late; after a
  // standstill the missed checks are dropped, not made up for.
  return lateMs < intervalMs ? new Date(dueAt) : now;
}

function createJob(monitor: ScheduledMonitor): CheckJob {
  return {
    // Derived from the last recorded scheduling: a repeated attempt gets the
    // same id, so the checkers store only one result for it.
    jobId: `${monitor.id}:${monitor.lastScheduledAt?.getTime() ?? 'first'}`,
    monitorId: monitor.id,
    url: monitor.url,
    expectedStatus: monitor.expectedStatus,
    timeoutSeconds: monitor.timeoutSeconds,
  };
}
