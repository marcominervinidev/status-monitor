# dummy-target

A small target for the tests. Every key is a target of its own that can be switched to
reachable, broken or slow, so nothing in a test has to call a real address.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/`; at runtime it needs `dist/`, `package.json` and the production packages (`npm ci --omit=dev`). Node.js 24 or later |
| Start | `npm start`, which runs `node dist/main.js`. In a container, run `node dist/main.js` directly |
| Port | `PORT`. Listens on all IPv4 interfaces |
| Environment | see below |
| Depends on | Nothing |
| Network | No internet access. Called by the tests (`/control`) and by `checker` (`/targets`). There is no authentication: for tests only |
| Scaling | **Exactly one instance**: the state is in memory and empty after a restart |
| Probes | `GET /healthz` answers 200 as soon as the process runs. There is no `/readyz`, because there is nothing to wait for |
| Stopping | Cuts open answers off and exits with code 0 |
| Files | Writes none |
| Tests | `npm test`. Needs only `npm ci`. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | required | no | `4000` | Port of everything below |
| `LOG_LEVEL` | optional | no | `info` | `fatal`, `error`, `warn`, `info`, `debug` or `trace`; default `info` |

If a value is missing or invalid, it logs one line that names the variable and exits with
code 1.

## Interface

| Call | Answer |
|---|---|
| `PUT /control/targets/<key>` with `{"mode":"up"}` | 204; the target now answers 200 |
| … with `{"mode":"broken"}` | 204; the target now answers 500 |
| … with `{"mode":"slow","delayMs":3000}` | 204; the target now answers 200 after the delay, 1 to 60000 ms, default 3000 |
| `DELETE /control/targets/<key>` | 204; the target is unknown again |
| `GET /targets/<key>` | as switched; 404 for an unknown key |

A key has 1 to 64 letters, digits or hyphens. Choose a random one per test.

## Development

```sh
npm ci
npm run build
PORT=4000 npm start
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
