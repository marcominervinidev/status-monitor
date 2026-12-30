# End-to-end tests

Cucumber scenarios that use the web interface in Chromium: add a monitor, see an outage, see
its end. In addition axe checks every page against WCAG 2.2 level A and AA.

## Handover to operations

| Topic | Content |
|---|---|
| Install | `npm ci`, then `npx playwright install --only-shell chromium`. Node.js 24 or later; there is no build, Node.js runs the TypeScript files directly |
| Browser | Belongs to the exact version of `@playwright/test` in `package.json`. An image or a cache that brings the browser needs the same version |
| Start | `npm test`. More arguments go to Cucumber: `npm test -- --tags @ac-1`, `npm test -- --parallel 1` |
| Environment | see below |
| Depends on | `web` with its `/api`, `api`, `scheduler` and `checker`, all ready, and one instance of [`dummy-target`](../fixtures/dummy-target/README.md). `checker` needs `ALLOW_PRIVATE_TARGETS=true` |
| Network | Calls `web` and `dummy-target`, never the internet. A request that the page itself sends to another host is blocked and fails the scenario. Not noticed are redirects to another host and WebSockets; only the network the tests run in can rule those out |
| Exit code | 0 if at least one scenario ran and all passed, otherwise not 0. A missing variable is named and ends the run |
| Reports | In `REPORT_DIR`: `e2e.xml` (JUnit) and `e2e.html`; for every failed scenario also `screenshots/<scenario>.png` and `traces/<scenario>.zip`. The folders are created if they are missing |

Open a trace with `npx playwright show-trace <file>`.

### Environment

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `WEB_BASE_URL` | required | no | `http://localhost:8080` | Address of `web`. Test data is created below its `/api` |
| `DUMMY_TARGET_CONTROL_URL` | required | no | `http://localhost:4000` | Where the tests switch `dummy-target` |
| `DUMMY_TARGET_URL` | required | no | `http://127.0.0.1:4000` | The same `dummy-target` as `checker` reaches it; this goes into the monitors |
| `STATE_TIMEOUT_MS` | optional | no | `30000` | Upper limit for every wait; default 30000 |
| `REPORT_DIR` | optional | no | `/reports` | Folder of the reports; default `reports/` |

## Behaviour

- No scenario waits for a fixed time. It watches the page until the state is there, or fails
  at `STATE_TIMEOUT_MS`.
- Every scenario creates its own monitor, looks only at it and deletes it afterwards.
  Existing data and scenarios that run at the same time do no harm, as long as fewer than 100
  incidents are ongoing: the page lists at most 100, ongoing ones first.
- After a run that was killed, monitors named `e2e-test-…` may remain.

## Run locally

Start the services as their READMEs say, `checker` in addition with
`ALLOW_PRIVATE_TARGETS=true`, `web` with `npm run build` and `npm start`, and `dummy-target`
with `PORT=4000`. Then:

```sh
npm ci
npx playwright install --only-shell chromium
WEB_BASE_URL=http://localhost:8080 \
DUMMY_TARGET_CONTROL_URL=http://localhost:4000 \
DUMMY_TARGET_URL=http://127.0.0.1:4000 \
npm test
```

`npm run lint`, `npm run typecheck` and `npm test -- --dry-run` check the tests themselves;
they need neither a browser nor an environment.
