const REQUEST_TIMEOUT_MS = 10_000;

export interface Answer<T> {
  status: number;
  body: T;
}

/** Any status is an answer; only a missing answer is an error. */
export async function call<T = unknown>(
  method: string,
  url: string,
  json?: unknown,
): Promise<Answer<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...(json !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(json),
      }),
    });
  } catch (error) {
    throw new Error(`${method} ${url} got no answer`, { cause: error });
  }
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('json');
  return { status: response.status, body: (isJson ? JSON.parse(text) : text) as T };
}
