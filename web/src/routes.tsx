import { useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';

/**
 * Every page has a path of its own. A web server has no file for it, so it has
 * to answer such a path with index.html.
 */
export type Route =
  | { page: 'overview' }
  | { page: 'incidents' }
  | { page: 'add' }
  | { page: 'history'; id: string }
  | { page: 'edit'; id: string }
  | { page: 'not-found' };

export const links = {
  overview: '/',
  incidents: '/incidents',
  add: '/monitors/new',
  history: (id: string) => `/monitors/${id}`,
  edit: (id: string) => `/monitors/${id}/edit`,
};

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, () => window.location.pathname));
}

/** Shows another page without loading the application again. */
export function navigate(path: string): void {
  // Like the browser, following a link to the current page adds no history entry.
  if (path === window.location.pathname) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  // The browser reports only back and forward, not what a script changes.
  window.dispatchEvent(new PopStateEvent('popstate'));
  document.documentElement.scrollTop = 0;
}

/** A link inside the application. Opening it in a new tab or window is left to the browser. */
export function Link({ href, ...rest }: ComponentProps<'a'> & { href: string }) {
  function follow(event: MouseEvent): void {
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  }
  return <a href={href} onClick={follow} {...rest} />;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function parseRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === links.overview) return { page: 'overview' };
  if (path === links.incidents) return { page: 'incidents' };
  if (path === links.add) return { page: 'add' };
  const [, id, edit] = /^\/monitors\/([^/]+)(\/edit)?$/.exec(path) ?? [];
  if (id) return { page: edit ? 'edit' : 'history', id };
  return { page: 'not-found' };
}
