import { errorCode } from './errors.js';

/** The start or end of an incident, as a checker puts it into the queue. */
export interface TransitionEvent {
  incidentId: string;
  monitorId: string;
  monitorName: string;
  url: string;
  kind: 'opened' | 'closed';
  at: string;
}

export interface NotifyDeps {
  store: {
    hasNotification(incidentId: string, kind: TransitionEvent['kind']): Promise<boolean>;
    saveNotification(event: TransitionEvent): Promise<void>;
  };
  webhookUrl?: string | undefined;
  webhookTimeoutMs?: number;
  log: {
    info(fields: object, message: string): void;
    error(fields: object, message: string): void;
  };
}

/**
 * Reports one transition. It rejects only when the notification cannot be
 * recorded; the event is then delivered again. A failed webhook is logged and
 * not repeated.
 */
export async function handleTransition(event: TransitionEvent, deps: NotifyDeps): Promise<void> {
  const { store, webhookUrl, webhookTimeoutMs = 5_000, log } = deps;
  const { incidentId, monitorId, monitorName, kind, at } = event;
  if (await store.hasNotification(incidentId, kind)) return;

  log.info({ incidentId, monitorId, monitorName, kind, at }, `incident ${kind}`);
  if (webhookUrl) {
    const failure = await callWebhook(webhookUrl, event, webhookTimeoutMs);
    if (failure) log.error({ incidentId, kind, reason: failure }, 'webhook failed');
  }
  // Last, so that a crash before this point repeats the notification instead of losing it.
  await store.saveNotification(event);
}

/** Returns why the call failed, without the secret address, or null. */
async function callWebhook(
  url: string,
  event: TransitionEvent,
  timeoutMs: number,
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.body?.cancel();
    return response.ok ? null : `status ${response.status}`;
  } catch (error) {
    // Error messages may quote the address, so only the kind of error is passed on.
    if (error instanceof Error && error.name === 'TimeoutError') return 'timeout';
    const cause = error instanceof Error ? error.cause : undefined;
    return errorCode(cause) ?? errorCode(error) ?? 'request failed';
  }
}
