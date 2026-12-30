import { useEffect, useRef, useState } from 'react';

const REFRESH_EVERY_MS = 5_000;

export interface Loaded<T> {
  /** The latest data; it stays when a later refresh fails. */
  data: T | undefined;
  error: string | undefined;
}

/** Loads data when the component appears and, unless switched off, refreshes it regularly. */
export function useData<T>(load: () => Promise<T>, { refresh = true } = {}): Loaded<T> {
  const [state, setState] = useState<Loaded<T>>({ data: undefined, error: undefined });
  const latestLoad = useRef(load);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function run(): Promise<void> {
      try {
        const data = await latestLoad.current();
        if (active) setState({ data, error: undefined });
      } catch (error) {
        if (active) setState((previous) => ({ ...previous, error: messageOf(error) }));
      }
      if (active && refresh) timer = setTimeout(() => void run(), REFRESH_EVERY_MS);
    }

    void run();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [refresh]);

  return state;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
