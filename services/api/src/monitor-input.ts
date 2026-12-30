import type { MonitorInput } from './server.js';

export const monitorInputSchema = {
  type: 'object',
  required: ['name', 'url', 'intervalSeconds'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', maxLength: 200 },
    url: { type: 'string', maxLength: 2_048 },
    intervalSeconds: { type: 'integer', minimum: 5, maximum: 86_400 },
    expectedStatus: { type: 'integer', minimum: 100, maximum: 599, default: 200 },
    timeoutSeconds: { type: 'integer', minimum: 1, maximum: 30, default: 5 },
    active: { type: 'boolean', default: true },
  },
} as const;

/** Names the first field that is wrong although it fits the schema. */
export function problemWith(input: MonitorInput): string | null {
  if (!input.name.trim()) return 'body/name must not be blank';
  if (input.name.includes('\0')) return 'body/name must not contain a null character';
  if (/\s|\0/.test(input.url) || !URL.canParse(input.url)) return 'body/url must be a valid URL';
  if (!['http:', 'https:'].includes(new URL(input.url).protocol)) {
    return 'body/url must use http or https';
  }
  if (input.timeoutSeconds > input.intervalSeconds) {
    return 'body/timeoutSeconds must not be longer than intervalSeconds';
  }
  return null;
}
