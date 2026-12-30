import { request as httpRequest, type RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { urlToHttpOptions } from 'node:url';
import { isPrivateAddress } from './address.js';
import { describeError } from './errors.js';
import type { CheckJob, CheckOutcome } from './process-job.js';

export interface CheckOptions {
  allowPrivateTargets: boolean;
  /** Returns every address of a host name; an address stands for itself. */
  resolve(host: string): Promise<string[]>;
  /** Aborts the check without an outcome, for example when the service stops. */
  signal?: AbortSignal;
}

/** Calls the target once. Whatever goes wrong with the target is part of the outcome. */
export async function runCheck(job: CheckJob, options: CheckOptions): Promise<CheckOutcome> {
  const { signal } = options;
  signal?.throwIfAborted();

  const startedAt = performance.now();
  const finish = (statusCode: number | null, error: string | null): CheckOutcome => ({
    success: error === null,
    statusCode,
    durationMs: Math.round(performance.now() - startedAt),
    error,
  });

  const limit = new AbortController();
  const timer = setTimeout(
    () => limit.abort(new Error(`timeout after ${job.timeoutSeconds} s`)),
    job.timeoutSeconds * 1_000,
  );
  const stop = (): void => limit.abort(signal?.reason);
  signal?.addEventListener('abort', stop, { once: true });

  try {
    const statusCode = await fetchStatus(new URL(job.url), options, limit.signal);
    return statusCode === job.expectedStatus
      ? finish(statusCode, null)
      : finish(statusCode, `unexpected status ${statusCode}, expected ${job.expectedStatus}`);
  } catch (error) {
    signal?.throwIfAborted();
    return finish(null, describeError(limit.signal.aborted ? limit.signal.reason : error));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

async function fetchStatus(
  url: URL,
  { allowPrivateTargets, resolve }: CheckOptions,
  signal: AbortSignal,
): Promise<number> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`protocol ${url.protocol} is not allowed, only http and https`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = await abortable(resolve(host), signal);
  if (addresses.length === 0) throw new Error(`${host} has no address`);
  if (!allowPrivateTargets && addresses.some(isPrivateAddress)) {
    throw new Error('target is in a private network, which is not allowed');
  }
  return requestStatus(url, addresses, signal);
}

/**
 * Connects to one of the given addresses only: resolving the name again could
 * give another, unchecked address. The host name stays in the request, so TLS
 * still uses it for SNI and for verifying the certificate.
 *
 * The signal ends the wait itself instead of relying on an event of the
 * connection, and the connection never outlives this function.
 */
async function requestStatus(url: URL, addresses: string[], signal: AbortSignal): Promise<number> {
  const candidates = addresses.map((address) => ({ address, family: isIP(address) }));
  const lookup: LookupFunction = (_host, { all }, callback) => {
    const [first] = candidates;
    if (all || !first) callback(null, candidates);
    else callback(null, first.address, first.family);
  };
  const options: RequestOptions = {
    ...urlToHttpOptions(url),
    // A connection of its own for every check, never one from a pool.
    agent: false,
    headers: { 'user-agent': 'status-monitor' },
    lookup,
  };
  const request = url.protocol === 'https:' ? httpsRequest(options) : httpRequest(options);

  // The status is all that counts: neither read the body nor follow a redirect.
  const status = new Promise<number>((resolve, reject) => {
    request.on('error', reject);
    request.on('response', (response) => {
      // Closing the connection below cuts the body off, which is no failure.
      response.on('error', () => {});
      resolve(response.statusCode ?? 0);
    });
    // Node.js reports 101 here and hands over the connection.
    request.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve(response.statusCode ?? 0);
    });
  });
  try {
    request.end();
    return await abortable(status, signal);
  } finally {
    request.destroy();
  }
}

/** Settles like the work, but rejects as soon as the signal aborts. */
function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(signal.reason);
    if (signal.aborted) abort();
    signal.addEventListener('abort', abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
