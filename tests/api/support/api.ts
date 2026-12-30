import assert from 'node:assert/strict';
import { getConfig } from './config.ts';
import { call, type Answer } from './http.ts';

export interface MonitorInput {
  name: string;
  url: string;
  intervalSeconds: number;
  timeoutSeconds: number;
  active: boolean;
}

export interface Monitor extends MonitorInput {
  id: string;
  state: 'up' | 'down' | 'unknown';
}

export interface CheckResult {
  id: string;
  success: boolean;
  statusCode: number | null;
  error: string | null;
}

export interface Incident {
  id: string;
  monitorId: string;
  startedAt: string;
  endedAt: string | null;
}

export function request<T>(method: string, path: string, json?: unknown): Promise<Answer<T>> {
  return call<T>(method, `${getConfig().apiBaseUrl}${path}`, json);
}

async function get<T>(path: string): Promise<T> {
  const { status, body } = await request<T>('GET', path);
  assert.equal(status, 200, `GET ${path}`);
  return body;
}

/** The latest results, newest first. */
export const resultsOf = (id: string) => get<CheckResult[]>(`/monitors/${id}/results`);

/** Only the incidents of this monitor: others may exist at the same time. */
export async function incidentsOf(id: string): Promise<Incident[]> {
  return (await get<Incident[]>('/incidents')).filter((incident) => incident.monitorId === id);
}

/** The state together with the latest result, which gives the reason when a wait fails. */
export async function stateOf(id: string) {
  const { state } = await get<Monitor>(`/monitors/${id}`);
  const [latestResult] = await resultsOf(id);
  return { state, latestResult };
}
