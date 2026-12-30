# web

The user interface: overview of all monitors, history of a monitor, incidents, and a form to
add and change monitors. It is built into static files; there is no process of its own.

## Handover to operations

| Topic | Content |
|---|---|
| Build | `npm ci`, then `npm run build`. The result is in `dist/` and is all that is needed at runtime. Node.js 24 or later, only for the build |
| Start | A web server delivers `dist/` and forwards `/api`, see below. `npm start` shows the built files locally with the same rules; it is not meant for operation |
| Port | Set by the web server, by convention 8080. `npm start` and `npm run dev` listen on `PORT`, default 8080 |
| Environment | None in operation, neither for the build nor at runtime. For local use see below |
| Depends on | `api`, reached through the web server |
| Network | No internet access. The only part of the application that is reachable from outside |
| Scaling | Any number of instances |
| Probes | None of its own. `GET /` answers 200 when the files are delivered; an endpoint such as `/healthz` is up to the web server |
| Tests | `npm test`. Needs only `npm ci`, no browser and no network. The JUnit report `unit.xml` goes to `REPORT_DIR`, default `reports/` |

### What the web server has to do

| Request | Rule |
|---|---|
| `/api/...` | Forward to `api` **without the prefix**: `/api/monitors` becomes `/monitors`. Keep method, body, query and status |
| a file that exists in `dist/` | Deliver it, with `index.html` for `/` |
| any other path, such as `/incidents` or `/monitors/<id>/edit` | Deliver `index.html` with status 200, without a redirect |

- The fallback to `index.html` is needed because pages have paths of their own, but no
  files. The application reads the path and shows the page. Without the fallback, reloading
  a page or opening a link to it ends in 404. For an unknown path the application itself
  shows "Page not found".
- Leave `/assets/` out of the fallback: a missing file there should be a 404, not a page.
- The files refer to each other from the root (`/assets/...`), so `dist/` has to be served at
  `/`, not below another path.
- Files under `dist/assets/` have a hash in their name and may be cached forever.
  `index.html` must not be cached without asking the server again.
- Forward only `/api/`. The probes of `api` would then also be reachable from outside, as
  `/api/metrics` for example; block them if that is not wanted.

### Environment for local use

| Name | Required | Secret | Example | Meaning |
|---|---|---|---|---|
| `PORT` | optional | no | `8080` | Port of `npm start` and `npm run dev`; default 8080 |
| `API_PROXY_TARGET` | optional | no | `http://localhost:3001` | Where both forward `/api` to; this is the default |

## Development

Start `api` first, see `services/api/README.md`.

```sh
npm ci
npm run dev
```

`npm run lint`, `npm run typecheck` and `npm test` check the code.
