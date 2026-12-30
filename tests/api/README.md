# API tests

Cucumber scenarios that follow a monitor through the running application: `api`, `scheduler`,
`checker`, PostgreSQL and Redis. They talk HTTP only and import no code of the services.

## Handover to operations

| Topic | Content |
|---|---|
| Install | `npm ci`. Node.js 24 or later; there is no build, Node.js runs the TypeScript files directly |
| Start | `npm test`. More arguments go to Cucumber: `npm test -- --tags @ac-1`, `npm test -- --parallel 1` |
| Environment | see below |
| Depends on | `api`, `scheduler` and `checker`, all ready, and one instance of [`dummy-target`](../fixtures/dummy-target/README.md). `checker` needs `ALLOW_PRIVATE_TARGETS=true`. `notifier` is not checked |
| Network | Calls `api` and `dummy-target`, never the internet |
| Exit code | 0 if at least one scenario ran and all passed, otherwise not 0. A missing variable is named and ends the run |
| Reports | `api.xml` (JUnit) and `api.html` in `REPORT_DIR`. The folder is created if it is missing |
| Duration | About 30 s with the default of 3 scenarios at a time; the shortest interval of a monitor is 5 s |

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `API_BASE_URL` | required | no | `http://localhost:3001` | Address of `api` |
| `DUMMY_TARGET_CONTROL_URL` | required | no | `http://localhost:4000` | Where the tests switch `dummy-target` |
| `DUMMY_TARGET_URL` | required | no | `http://127.0.0.1:4000` | The same `dummy-target` as `checker` reaches it; this goes into the monitors |
| `STATE_TIMEOUT_MS` | optional | no | `30000` | Upper limit for every wait; default 30000 |
| `REPORT_DIR` | optional | no | `/reports` | Folder of the reports; default `reports/` |

## Behaviour

- No scenario waits for a fixed time. It asks until the state is there, or fails at
  `STATE_TIMEOUT_MS` with the last answer. If that says `target is in a private network`,
  `ALLOW_PRIVATE_TARGETS` is missing at `checker`.
- Every scenario creates its own monitors, looks only at them and deletes them afterwards.
  Existing data and scenarios that run at the same time do no harm, with one limit: `api`
  lists at most 100 incidents, ongoing ones first, so fewer than 100 may be ongoing.
- After a run that was killed, monitors named `api-test-…` may remain.

## Run locally

Start the services as their READMEs say, `checker` in addition with
`ALLOW_PRIVATE_TARGETS=true`, and `dummy-target` with `PORT=4000`. Then:

```sh
npm ci
API_BASE_URL=http://localhost:3001 \
DUMMY_TARGET_CONTROL_URL=http://localhost:4000 \
DUMMY_TARGET_URL=http://127.0.0.1:4000 \
npm test
```

`npm run lint`, `npm run typecheck` and `npm test -- --dry-run` check the tests themselves;
they need no environment.
