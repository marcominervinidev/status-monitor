import type { ApiClient, Incident } from './api-client';
import { ErrorMessage, Loading, ScrollArea, Time } from './common';
import { Link, links } from './routes';
import { useData } from './use-data';

export function IncidentsPage({ api }: { api: ApiClient }) {
  const { data, error } = useData(() => api.listIncidents());
  return (
    <>
      <h1>Incidents</h1>
      <ErrorMessage text={error} />
      {data ? <IncidentTable incidents={data} /> : error === undefined && <Loading />}
    </>
  );
}

function IncidentTable({ incidents }: { incidents: Incident[] }) {
  if (incidents.length === 0) return <p className="hint">No incidents yet</p>;
  return (
    <ScrollArea>
      <table>
        <thead>
          <tr>
            <th scope="col">Monitor</th>
            <th scope="col">Started</th>
            <th scope="col">Ended</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((incident) => (
            <tr key={incident.id}>
              <td>
                <Link href={links.history(incident.monitorId)}>{incident.monitorName}</Link>
              </td>
              <td>
                <Time value={incident.startedAt} />
              </td>
              <td>
                {incident.endedAt ? (
                  <Time value={incident.endedAt} />
                ) : (
                  <span className="state down">Ongoing</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}
