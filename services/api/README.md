# api

Manages monitors and serves check results and incidents as JSON. It also owns the
database schema: it creates and updates it at every start, the other services wait for it.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/`; at runtime it needs `dist/`, `package.json` and the production packages (`npm ci --omit=dev`). Node.js 24 or later |
| Start | `npm start`, which runs `node dist/main.js`. In a container, run `node dist/main.js` directly: one process less between the signal and the service |
| Port | `PORT`, by convention 3001. Listens on all IPv4 interfaces |
| Environment | see below |
| Depends on | PostgreSQL 13 or later. Not Redis |
| Network | No internet access. Called by `web`; there is no authentication, so do not publish the port |
| Scaling | Any number of instances. Instances that start together take turns with the schema |
| Probes | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /version`, see below |
| Stopping | Finishes running requests and exits with code 0 |
| Files | Writes none |
| Tests | `npm test`. Needs only `npm ci`, no database and no network. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | required | no | `3001` | Port of the interface and of all probes |
| `DATABASE_URL` | required | yes | `postgres://monitor:dev-only@localhost:5432/monitor` | Connection to PostgreSQL. A URL; escape special characters in the password |
| `DATABASE_URL_FILE` | instead of `DATABASE_URL` | the file is | `/run/secrets/database_url` | Path of a file that contains the URL. Setting both variables is an error |
| `LOG_LEVEL` | optional | no | `info` | `fatal`, `error`, `warn`, `info`, `debug` or `trace`; default `info` |
| `APP_VERSION` | optional | no | `1.2.3` | Answer of `/version`; default `dev` |

If a value is missing or invalid, the service logs one line that names the variable and exits
with code 1.

### Probes

| Path | Answer |
|---|---|
| `/healthz` | 200 as soon as the process runs |
| `/readyz` | 200 if ready, otherwise 503 with the name of the failed dependency. Ready means: PostgreSQL answers and the schema exists. A dependency that does not answer counts as failed after 2 s, so give the probe more than that |
| `/metrics` | Prometheus text format |
| `/version` | `{"version":"…"}` |

## Interface

| Call | Answer |
|---|---|
| `GET /monitors` | all monitors with `state` (`up`, `down`, `unknown`) and `lastCheckedAt` |
| `POST /monitors` | 201 with the new monitor, 400 with the name of the wrong field |
| `GET /monitors/:id` | one monitor |
| `PUT /monitors/:id` | replaces all settings; a setting that is left out gets its default |
| `DELETE /monitors/:id` | 204; also deletes results and incidents |
| `GET /monitors/:id/results` | the latest 100 results, newest first |
| `GET /incidents` | at most 100 incidents, ongoing ones first, then newest first |

| Field | Rule | Default |
|---|---|---|
| `name` | 1 to 200 characters | – |
| `url` | `http` or `https` | – |
| `intervalSeconds` | 5 to 86400 | – |
| `expectedStatus` | 100 to 599 | 200 |
| `timeoutSeconds` | 1 to 30, not longer than the interval | 5 |
| `active` | `true` or `false` | `true` |

An unknown id is answered with 404.

## Development

```sh
docker run -d --name sm-pg -p 127.0.0.1:5432:5432 -e POSTGRES_USER=monitor -e POSTGRES_PASSWORD=dev-only -e POSTGRES_DB=monitor postgres:18.1-alpine

npm ci
npm run build
PORT=3001 \
DATABASE_URL=postgres://monitor:dev-only@localhost:5432/monitor \
npm start
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
