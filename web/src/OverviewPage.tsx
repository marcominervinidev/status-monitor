import type { ApiClient, Monitor } from './api-client';
import { ErrorMessage, Loading, ScrollArea, Time } from './common';
import { Link, links } from './routes';
import { useData } from './use-data';

const STATES: Record<Monitor['state'], string> = {
  up: 'Up',
  down: 'Down',
  unknown: 'Not checked yet',
};

export function OverviewPage({ api }: { api: ApiClient }) {
  const { data, error } = useData(() => api.listMonitors());
  return (
    <>
      <h1>Monitors</h1>
      <ErrorMessage text={error} />
      {data ? <MonitorTable monitors={data} /> : error === undefined && <Loading />}
    </>
  );
}

function MonitorTable({ monitors }: { monitors: Monitor[] }) {
  if (monitors.length === 0) return <p className="hint">No monitors yet</p>;
  return (
    <ScrollArea>
      <table>
        <thead>
          <tr>
            <th scope="col">State</th>
            <th scope="col">Name</th>
            <th scope="col">URL</th>
            <th scope="col">Checks</th>
            <th scope="col">Last check</th>
          </tr>
        </thead>
        <tbody>
          {monitors.map((monitor) => (
            <tr key={monitor.id}>
              <td>
                <span className={`state ${monitor.state}`}>{STATES[monitor.state]}</span>
              </td>
              <td>
                <Link href={links.history(monitor.id)}>{monitor.name}</Link>
              </td>
              <td className="address">{monitor.url}</td>
              <td>{monitor.active ? `every ${monitor.intervalSeconds} s` : 'inactive'}</td>
              <td>{monitor.lastCheckedAt ? <Time value={monitor.lastCheckedAt} /> : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}
