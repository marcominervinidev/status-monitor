import type { ApiClient, CheckResult, Monitor } from './api-client';
import { ErrorMessage, Loading, ScrollArea, Time } from './common';
import { Link, links } from './routes';
import { useData } from './use-data';

export function HistoryPage({ api, id }: { api: ApiClient; id: string }) {
  const { data, error } = useData(async () => {
    const [monitors, results] = await Promise.all([api.listMonitors(), api.listResults(id)]);
    const monitor = monitors.find((entry) => entry.id === id);
    if (!monitor) throw new Error('Monitor not found');
    return { monitor, results };
  });
  return (
    <>
      <ErrorMessage text={error} />
      {data ? <History {...data} /> : error === undefined && <Loading />}
    </>
  );
}

function History({ monitor, results }: { monitor: Monitor; results: CheckResult[] }) {
  return (
    <>
      <h1>{monitor.name}</h1>
      <p className="address">{monitor.url}</p>
      <p>
        <Link href={links.edit(monitor.id)}>Edit</Link>
      </p>
      {results.length === 0 ? (
        <p className="hint">No checks yet</p>
      ) : (
        <ScrollArea>
          <table>
            <caption>Latest checks</caption>
            <thead>
              <tr>
                <th scope="col">Result</th>
                <th scope="col">Time</th>
                <th scope="col">Status</th>
                <th scope="col">Duration</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result) => (
                <tr key={result.id}>
                  <td>
                    <span className={`state ${result.success ? 'up' : 'down'}`}>
                      {result.success ? 'OK' : 'Failed'}
                    </span>
                  </td>
                  <td>
                    <Time value={result.checkedAt} />
                  </td>
                  <td>{result.statusCode ?? '–'}</td>
                  <td>{result.durationMs} ms</td>
                  <td>{result.error ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </>
  );
}
