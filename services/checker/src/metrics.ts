import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

export interface Metrics {
  recordCheck(result: 'success' | 'failure', durationSeconds: number): void;
  render(): Promise<string>;
}

export function createMetrics(): Metrics {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const checks = new Counter({
    name: 'status_monitor_checks_total',
    help: 'Finished checks by result.',
    labelNames: ['result'],
    registers: [registry],
  });
  const duration = new Histogram({
    name: 'status_monitor_check_duration_seconds',
    help: 'Duration of finished checks in seconds.',
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
    registers: [registry],
  });
  // Both series exist from the start, so a rate does not miss the first check.
  checks.inc({ result: 'success' }, 0);
  checks.inc({ result: 'failure' }, 0);

  return {
    recordCheck(result, durationSeconds) {
      checks.inc({ result });
      duration.observe(durationSeconds);
    },
    render: () => registry.metrics(),
  };
}
