import { describe, expect, it } from 'vitest';
import { detectTransition } from './incident.js';

const up = { success: true, incidentOpen: false };
const down = { success: false, incidentOpen: true };
const neverUp = { success: false, incidentOpen: false };

describe('detectTransition', () => {
  it.each([
    ['the first check succeeds', null, true, null],
    ['the first check fails', null, false, null],
    ['a reachable monitor stays reachable', up, true, null],
    ['a reachable monitor fails', up, false, 'opened'],
    ['a failing monitor keeps failing', down, false, null],
    ['a failing monitor recovers', down, true, 'closed'],
    ['a monitor that was never reachable keeps failing', neverUp, false, null],
    ['a monitor that was never reachable succeeds', neverUp, true, null],
  ])('when %s', (_case, previous, success, expected) => {
    expect(detectTransition(previous, success)).toBe(expected);
  });

  it('opens and closes one incident over success, failure, failure, success', () => {
    let previous: Parameters<typeof detectTransition>[0] = null;
    const transitions = [true, false, false, true].map((success) => {
      const transition = detectTransition(previous, success);
      const wasOpen: boolean = previous?.incidentOpen ?? false;
      previous = {
        success,
        incidentOpen: transition === 'opened' || (wasOpen && transition !== 'closed'),
      };
      return transition;
    });

    expect(transitions).toEqual([null, 'opened', null, 'closed']);
  });
});
