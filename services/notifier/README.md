# notifier

Takes the start and end of incidents from the queue, logs each one and sends it to a webhook
if there is one.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/`; at runtime it needs `dist/`, `package.json` and the production packages (`npm ci --omit=dev`). Node.js 24 or later |
| Start | `npm start`, which runs `node dist/main.js`. In a container, run `node dist/main.js` directly: one process less between the signal and the service |
| Port | `PORT`, by convention 3004. Listens on all IPv4 interfaces |
| Environment | see below |
| Depends on | PostgreSQL 13 or later with the schema created by `api`, Redis 6.2 or later. It waits for all of them, so the start order does not matter |
| Network | **Needs internet access** if `NOTIFY_WEBHOOK_URL` is set: DNS and that one address. Proxy variables are not used. Nobody calls it except probes and metrics |
| Scaling | Any number of instances |
| Probes | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /version`, see below |
| Stopping | Finishes the current notification and exits with code 0 within 10 s |
| Files | Writes none |
| Tests | `npm test`. Needs only `npm ci`, no database and no network. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | required | no | `3004` | Port of the probes; there is no other interface |
| `DATABASE_URL` | required | yes | `postgres://monitor:dev-only@localhost:5432/monitor` | Connection to PostgreSQL. A URL; escape special characters in the password |
| `DATABASE_URL_FILE` | instead of `DATABASE_URL` | the file is | `/run/secrets/database_url` | Path of a file that contains the URL. Setting both variables is an error |
| `REDIS_URL` | required | no | `redis://localhost:6379` | Connection to Redis, `redis://` or `rediss://`. Appears in no log line, but can only be given as a variable, so do not put a password into it |
| `NOTIFY_WEBHOOK_URL` | optional | yes | `https://hooks.example.com/abc` | Receives each notification as a JSON `POST`. Without it, notifications are only logged |
| `NOTIFY_WEBHOOK_URL_FILE` | instead of `NOTIFY_WEBHOOK_URL` | the file is | `/run/secrets/notify_webhook_url` | Path of a file that contains the address. Setting both variables is an error; an empty file is one too |
| `LOG_LEVEL` | optional | no | `info` | `fatal`, `error`, `warn`, `info`, `debug` or `trace`; default `info` |
| `APP_VERSION` | optional | no | `1.2.3` | Answer of `/version`; default `dev` |

If a value is missing or invalid, the service logs one line that names the variable and exits
with code 1.

### Probes

| Path | Answer |
|---|---|
| `/healthz` | 200 as soon as the process runs |
| `/readyz` | 200 if ready, otherwise 503 with the name of the failed dependency. Ready means: PostgreSQL answers, `api` has created the schema, and Redis answers. The webhook is not checked. A dependency that does not answer counts as failed after 2 s, so give the probe more than that |
| `/metrics` | Prometheus text format |
| `/version` | `{"version":"…"}` |

## Behaviour

- Each start and each end of an incident is logged with level `info`, so `LOG_LEVEL=warn`
  hides them.
- The webhook has 5 s to answer with a 2xx status. A failure is logged without the address
  and not repeated.
- A notification that could not be recorded in PostgreSQL is delivered again after 60 s. Then,
  or if an instance dies at the wrong moment, a webhook can be called twice.

```json
{
  "incidentId": "7b0f…", "monitorId": "25c1…", "monitorName": "Shop",
  "url": "https://shop.example.com/", "kind": "opened", "at": "2026-01-01T00:00:00.000Z"
}
```

`kind` is `opened` or `closed`.

## Development

```sh
docker run -d --name sm-pg -p 127.0.0.1:5432:5432 -e POSTGRES_USER=monitor -e POSTGRES_PASSWORD=dev-only -e POSTGRES_DB=monitor postgres:18.1-alpine
docker run -d --name sm-redis -p 127.0.0.1:6379:6379 redis:8.10.2-alpine

npm ci
npm run build
PORT=3004 \
DATABASE_URL=postgres://monitor:dev-only@localhost:5432/monitor \
REDIS_URL=redis://localhost:6379 \
npm start
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
