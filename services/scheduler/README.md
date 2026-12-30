# scheduler

Looks once per second for monitors that are due and puts one job for each into the queue.
Deletes old check results.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/`; at runtime it needs `dist/`, `package.json` and the production packages (`npm ci --omit=dev`). Node.js 24 or later |
| Start | `npm start`, which runs `node dist/main.js`. In a container, run `node dist/main.js` directly: one process less between the signal and the service |
| Port | `PORT`, by convention 3002. Listens on all IPv4 interfaces |
| Environment | see below |
| Depends on | PostgreSQL 13 or later with the schema created by `api`, Redis 6.2 or later. It waits for all of them, so the start order does not matter |
| Network | No internet access. Nobody calls it except probes and metrics |
| Scaling | **Exactly one instance**, also during an update: stop the old one before starting the new one |
| Probes | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /version`, see below |
| Stopping | Finishes the current round and the current portion of a cleanup, then exits with code 0 within 10 s. The next start deletes the rest |
| Files | Writes none |
| Tests | `npm test`. Needs only `npm ci`, no database and no network. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | required | no | `3002` | Port of the probes; there is no other interface |
| `DATABASE_URL` | required | yes | `postgres://monitor:dev-only@localhost:5432/monitor` | Connection to PostgreSQL. A URL; escape special characters in the password |
| `DATABASE_URL_FILE` | instead of `DATABASE_URL` | the file is | `/run/secrets/database_url` | Path of a file that contains the URL. Setting both variables is an error |
| `REDIS_URL` | required | no | `redis://localhost:6379` | Connection to Redis, `redis://` or `rediss://`. Appears in no log line, but can only be given as a variable, so do not put a password into it |
| `RESULT_RETENTION_DAYS` | optional | no | `30` | Check results older than this many days are deleted; whole number from 1 to 3650, default 30 |
| `LOG_LEVEL` | optional | no | `info` | `fatal`, `error`, `warn`, `info`, `debug` or `trace`; default `info` |
| `APP_VERSION` | optional | no | `1.2.3` | Answer of `/version`; default `dev` |

If a value is missing or invalid, the service logs one line that names the variable and exits
with code 1.

### Probes

| Path | Answer |
|---|---|
| `/healthz` | 200 as soon as the process runs |
| `/readyz` | 200 if ready, otherwise 503 with the name of the failed dependency. Ready means: PostgreSQL answers, `api` has created the schema, and Redis answers. A dependency that does not answer counts as failed after 2 s, so give the probe more than that |
| `/metrics` | Prometheus text format |
| `/version` | `{"version":"…"}` |

## Behaviour

- A monitor is recorded as scheduled only after its job is in the queue. If Redis is down,
  it stays due and is scheduled when Redis is back.
- After a standstill every overdue monitor gets one job, not one for every missed interval.
- Jobs are kept in the Redis stream `status-monitor:checks`. If no `checker` runs, it grows.
- Results older than `RESULT_RETENTION_DAYS` are deleted at the start, as soon as the
  database is ready, and then every hour. **A shorter period takes effect at the next start
  and cannot be undone.**
- Always kept: the latest result of every monitor, also of inactive ones, and all incidents.
- The cleanup deletes portions of up to 1,000 results beside the scheduling, so checks stay on
  time as long as the database has capacity to spare. If it is overloaded, a large cleanup,
  such as the first one on a big database, can delay checks. A run that deletes something
  logs one line with the number, `deleted`, also when it is interrupted. After a failure it
  logs an error and tries again an hour later.

## Development

```sh
docker run -d --name sm-pg -p 127.0.0.1:5432:5432 -e POSTGRES_USER=monitor -e POSTGRES_PASSWORD=dev-only -e POSTGRES_DB=monitor postgres:18.1-alpine
docker run -d --name sm-redis -p 127.0.0.1:6379:6379 redis:8.10.2-alpine

npm ci
npm run build
PORT=3002 \
DATABASE_URL=postgres://monitor:dev-only@localhost:5432/monitor \
REDIS_URL=redis://localhost:6379 \
npm start
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
