import { describe, expect, it } from 'vitest';
import { createMetrics } from './metrics.js';

describe('check metrics', () => {
  it('counts checks by result and measures their duration', async () => {
    const metrics = createMetrics();
    metrics.recordCheck('success', 0.5);
    metrics.recordCheck('success', 0.25);
    metrics.recordCheck('failure', 0.25);

    const lines = (await metrics.render()).split('\n');

    expect(lines).toContain('# TYPE status_monitor_checks_total counter');
    expect(lines).toContain('status_monitor_checks_total{result="success"} 2');
    expect(lines).toContain('status_monitor_checks_total{result="failure"} 1');
    expect(lines).toContain('# TYPE status_monitor_check_duration_seconds histogram');
    expect(lines).toContain('status_monitor_check_duration_seconds_count 3');
    expect(lines).toContain('status_monitor_check_duration_seconds_sum 1');
  });
});
