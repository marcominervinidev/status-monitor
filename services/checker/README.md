# checker

Takes jobs from the queue, calls the address, stores the result and reports when a monitor
goes down or comes back.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/`; at runtime it needs `dist/`, `package.json` and the production packages (`npm ci --omit=dev`). Node.js 24 or later |
| Start | `npm start`, which runs `node dist/main.js`. In a container, run `node dist/main.js` directly: one process less between the signal and the service |
| Port | `PORT`, by convention 3003. Listens on all IPv4 interfaces |
| Environment | see below |
| Depends on | PostgreSQL 13 or later with the schema created by `api`, Redis 6.2 or later. It waits for all of them, so the start order does not matter |
| Network | **Needs internet access**: DNS, and HTTP and HTTPS to any address and port a monitor names. Proxy variables are not used. Nobody calls it except probes and metrics |
| Scaling | Any number of instances; the queue divides the work. Each uses up to 10 PostgreSQL connections and 2 Redis connections |
| Probes | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /version`, see below |
| Stopping | Running checks get 8 s, then they are aborted and stay in the queue. Exits with code 0 within 10 s, so allow at least 10 s before a hard kill, better 15 s |
| Files | Writes none |
| Tests | `npm test`. Needs only `npm ci`, no database and no network. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | required | no | `3003` | Port of the probes; there is no other interface |
| `DATABASE_URL` | required | yes | `postgres://monitor:dev-only@localhost:5432/monitor` | Connection to PostgreSQL. A URL; escape special characters in the password |
| `DATABASE_URL_FILE` | instead of `DATABASE_URL` | the file is | `/run/secrets/database_url` | Path of a file that contains the URL. Setting both variables is an error |
| `REDIS_URL` | required | no | `redis://localhost:6379` | Connection to Redis, `redis://` or `rediss://`. Appears in no log line, but can only be given as a variable, so do not put a password into it |
| `CHECK_CONCURRENCY` | required | no | `10` | Checks one instance runs at the same time, 1 to 1000 |
| `ALLOW_PRIVATE_TARGETS` | optional | no | `false` | Only `true` allows targets in private networks, for example in tests; every other value means no |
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

- A job leaves the queue only after its result is stored. If an instance dies or gives a job
  up, another one takes it over after 60 s. The address may then be called twice, but only
  one result is stored per job.
- Without `ALLOW_PRIVATE_TARGETS=true`, a target is refused if any of its addresses is
  private, local or otherwise not public. The check connects only to the addresses it
  verified; TLS still uses the host name for SNI and for the certificate.
- "Not public" follows the IANA registries of special-purpose addresses, including IPv4
  addresses inside IPv6 ones. NAT64 is recognised by its standard prefix `64:ff9b::/96`; a
  network with a NAT64 prefix of its own has to block private targets itself.
- Redirects are not followed; the status of the first answer counts, also a 101.
- The time limit covers the whole check, whatever the target does with the connection.
- Certificates are verified against the root certificates that come with Node.js. More can be
  added with the Node.js variable `NODE_EXTRA_CA_CERTS`.

## Metrics of its own

| Name | Type | Meaning |
|---|---|---|
| `status_monitor_checks_total{result="success\|failure"}` | counter | finished checks |
| `status_monitor_check_duration_seconds` | histogram | duration of finished checks |

## Development

```sh
docker run -d --name sm-pg -p 127.0.0.1:5432:5432 -e POSTGRES_USER=monitor -e POSTGRES_PASSWORD=dev-only -e POSTGRES_DB=monitor postgres:18.1-alpine
docker run -d --name sm-redis -p 127.0.0.1:6379:6379 redis:8.10.2-alpine

npm ci
npm run build
PORT=3003 \
DATABASE_URL=postgres://monitor:dev-only@localhost:5432/monitor \
REDIS_URL=redis://localhost:6379 \
CHECK_CONCURRENCY=10 \
npm start
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
