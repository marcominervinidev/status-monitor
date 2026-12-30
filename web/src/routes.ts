import { useSyncExternalStore } from 'react';

/**
 * The page is kept in the fragment of the address. The web server never sees
 * it, so it only has to deliver files and needs no rule for page addresses.
 */
export type Route =
  | { page: 'overview' }
  | { page: 'incidents' }
  | { page: 'add' }
  | { page: 'history'; id: string }
  | { page: 'edit'; id: string };

export const links = {
  overview: '#/',
  incidents: '#/incidents',
  add: '#/add',
  history: (id: string) => `#/monitors/${id}`,
  edit: (id: string) => `#/monitors/${id}/edit`,
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function parseRoute(hash: string): Route {
  if (hash === links.incidents) return { page: 'incidents' };
  if (hash === links.add) return { page: 'add' };
  const [, id, edit] = /^#\/monitors\/([^/]+)(\/edit)?$/.exec(hash) ?? [];
  if (id) return { page: edit ? 'edit' : 'history', id };
  return { page: 'overview' };
}
