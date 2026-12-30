import type { ApiClient } from './api-client';
import { HistoryPage } from './HistoryPage';
import { IncidentsPage } from './IncidentsPage';
import { AddMonitorPage, EditMonitorPage } from './MonitorForm';
import { OverviewPage } from './OverviewPage';
import { Link, links, useRoute, type Route } from './routes';

export function App({ api }: { api: ApiClient }) {
  const route = useRoute();
  return (
    <>
      <header className="site-header">
        <span className="site-name">Status Monitor</span>
        <nav aria-label="Main">
          <NavLink href={links.overview} current={route.page === 'overview'} text="Monitors" />
          <NavLink href={links.incidents} current={route.page === 'incidents'} text="Incidents" />
          <NavLink href={links.add} current={route.page === 'add'} text="Add monitor" />
        </nav>
      </header>
      <main>
        <Page api={api} route={route} />
      </main>
    </>
  );
}

function NavLink({ href, current, text }: { href: string; current: boolean; text: string }) {
  return (
    <Link href={href} aria-current={current ? 'page' : undefined}>
      {text}
    </Link>
  );
}

function Page({ api, route }: { api: ApiClient; route: Route }) {
  // The key gives every monitor a page of its own, without data of the previous one.
  switch (route.page) {
    case 'overview':
      return <OverviewPage api={api} />;
    case 'incidents':
      return <IncidentsPage api={api} />;
    case 'add':
      return <AddMonitorPage api={api} />;
    case 'history':
      return <HistoryPage key={route.id} api={api} id={route.id} />;
    case 'edit':
      return <EditMonitorPage key={route.id} api={api} id={route.id} />;
    case 'not-found':
      return <NotFoundPage />;
  }
}

function NotFoundPage() {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        <Link href={links.overview}>Back to the overview</Link>
      </p>
    </>
  );
}
