export interface Config {
  apiBaseUrl: string;
  dummyTargetControlUrl: string;
  dummyTargetUrl: string;
  stateTimeoutMs: number;
}

let config: Config | undefined;

/** Read on first use, not on import: a dry run needs no environment. */
export function getConfig(): Config {
  config ??= {
    apiBaseUrl: address('API_BASE_URL'),
    dummyTargetControlUrl: address('DUMMY_TARGET_CONTROL_URL'),
    dummyTargetUrl: address('DUMMY_TARGET_URL'),
    stateTimeoutMs: milliseconds('STATE_TIMEOUT_MS', 30_000),
  };
  return config;
}

function address(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required but not set`);
  if (!/^https?:$/.test(URL.parse(value)?.protocol ?? '')) {
    throw new Error(`${name} must be an http or https address`);
  }
  return value.replace(/\/+$/, '');
}

function milliseconds(name: string, fallback: number): number {
  const value = process.env[name] || String(fallback);
  if (!/^[1-9]\d*$/.test(value)) throw new Error(`${name} must be a whole number above 0`);
  return Number(value);
}
