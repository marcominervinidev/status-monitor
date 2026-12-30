export interface PreviousCheck {
  success: boolean;
  incidentOpen: boolean;
}

export type Transition = 'opened' | 'closed';

/**
 * An incident starts with the first failure after a success and ends with the
 * next success. A monitor that was never reachable has no incident.
 */
export function detectTransition(
  previous: PreviousCheck | null,
  success: boolean,
): Transition | null {
  if (!previous) return null;
  if (success) return previous.incidentOpen ? 'closed' : null;
  return previous.success && !previous.incidentOpen ? 'opened' : null;
}
