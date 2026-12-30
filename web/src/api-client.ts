export interface MonitorInput {
  name: string;
  url: string;
  intervalSeconds: number;
  expectedStatus: number;
  timeoutSeconds: number;
  active: boolean;
}

export interface Monitor extends MonitorInput {
  id: string;
  state: 'up' | 'down' | 'unknown';
  lastCheckedAt: string | null;
}

export interface CheckResult {
  id: string;
  checkedAt: string;
  success: boolean;
  statusCode: number | null;
  durationMs: number;
  error: string | null;
}

export interface Incident {
  id: string;
  monitorId: string;
  monitorName: string;
  startedAt: string;
  endedAt: string | null;
}

/** Every call rejects with an error whose message can be shown to the user. */
export interface ApiClient {
  listMonitors(): Promise<Monitor[]>;
  listResults(monitorId: string): Promise<CheckResult[]>;
  listIncidents(): Promise<Incident[]>;
  createMonitor(input: MonitorInput): Promise<Monitor>;
  updateMonitor(id: string, input: MonitorInput): Promise<Monitor>;
}

export function createApiClient(baseUrl: string): ApiClient {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, init);
    if (!response.ok) throw new Error(await failureMessage(response));
    return (await response.json()) as T;
  }

  const send = <T>(method: string, path: string, body: unknown): Promise<T> =>
    call<T>(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  const monitorPath = (id: string): string => `/monitors/${encodeURIComponent(id)}`;

  return {
    listMonitors: () => call('/monitors'),
    listResults: (monitorId) => call(`${monitorPath(monitorId)}/results`),
    listIncidents: () => call('/incidents'),
    createMonitor: (input) => send('POST', '/monitors', input),
    updateMonitor: (id, input) => send('PUT', monitorPath(id), input),
  };
}

async function failureMessage(response: Response): Promise<string> {
  try {
    const { message } = (await response.json()) as { message?: unknown };
    if (typeof message === 'string') return message;
  } catch {
    // Not from the api, for example the error page of a proxy.
  }
  return `${response.status} ${response.statusText}`.trim();
}
