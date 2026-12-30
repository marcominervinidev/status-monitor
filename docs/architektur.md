# Architektur

Der Status-Monitor prüft in festen Abständen Webadressen, speichert die Ergebnisse, erkennt
Ausfälle und meldet sie. Er bleibt fachlich klein: Der Wert des Projekts liegt im Betrieb.

## Bausteine

| Baustein | Aufgabe | Port | Skalierung |
|---|---|---|---|
| `web` | Oberfläche: Übersicht aller Ziele, Verlauf, Ausfälle, Ziele anlegen | 8080 | beliebig |
| `api` | Ziele verwalten, Ergebnisse und Ausfälle ausliefern | 3001 | beliebig |
| `scheduler` | stellt jede fällige Prüfung als Auftrag in die Warteschlange, löscht alte Ergebnisse | 3002 | **genau eine Instanz** |
| `checker` | holt Aufträge ab, ruft die Adresse auf, speichert das Ergebnis, meldet Zustandswechsel | 3003 | beliebig, der Arbeiter der Anwendung |
| `notifier` | nimmt Zustandswechsel entgegen und schickt eine Meldung an einen Webhook | 3004 | beliebig |
| PostgreSQL | Ziele, Ergebnisse, Ausfälle, Meldungen | 5432 | — |
| Redis | Warteschlange für Prüfaufträge, Warteschlange für Zustandswechsel | 6379 | — |

```mermaid
flowchart LR
  B[Browser] --> W[web]
  W -->|/api| A[api]
  A --> PG[(PostgreSQL)]
  S[scheduler] --> PG
  S -->|Auftrag| R[(Redis)]
  R -->|Auftrag| C[checker]
  C -->|HTTP| Z((Ziele im Netz))
  C --> PG
  C -->|Zustandswechsel| R
  R -->|Zustandswechsel| N[notifier]
  N -->|HTTP| H((Webhook))
  N --> PG
```

Zwei Eigenschaften machen die Anwendung für den Betrieb interessant:

- **Arbeiter und Einzelgänger.** `checker` lässt sich beliebig oft starten, die Warteschlange
  verteilt die Arbeit. `scheduler` darf nur einmal laufen, sonst wird doppelt geprüft.
- **Nur zwei Bausteine sprechen nach außen.** `checker` und `notifier` brauchen Zugang zum
  Internet, alle anderen nicht. Nur `web` ist von außen erreichbar.

## Technik

| Bereich | Wahl |
|---|---|
| Sprache | TypeScript |
| Laufzeit der Dienste | Node.js, aktuelle LTS-Version |
| Web-Framework der Dienste | Fastify |
| Oberfläche | React mit Vite, ausgeliefert als statische Dateien |
| Datenhaltung | PostgreSQL und Redis |
| Unit-Tests | Vitest, neben dem Modul |
| API-Tests | Cucumber über HTTP gegen die laufende Umgebung |
| Oberflächentests | Cucumber mit Playwright, dazu axe für Barrierefreiheit |
| Paketverwaltung | npm, je Baustein ein eigenes `package.json` mit Lockfile |

## Ordner

```
services/
  api/          src/, package.json, README.md
  scheduler/
  checker/
  notifier/
web/            src/, package.json, README.md
tests/
  api/          Cucumber: features/, steps/
  e2e/          Cucumber mit Playwright: features/, steps/
  fixtures/
    dummy-target/   kleiner Dienst, der sich auf erreichbar, kaputt oder langsam schalten lässt
docs/           Fahrplan, Architektur, Teststrategie, Lessons
tickets/        Tickets je Stufe als Vorlage für die Issues
lernen/         Lerneinheiten des Trainers
deploy/         ab Stufe 2
```

Jeder Baustein ist für sich baubar und testbar. Es gibt keinen Code, der über Ordnergrenzen
eingebunden wird. So bekommt jeder Baustein ein eigenes Image.

## Fachlichkeit in Kurzform

Ein **Ziel** (monitor) hat Name, Adresse, Abstand in Sekunden, erwarteten Statuscode,
Zeitlimit und einen Schalter aktiv/inaktiv. Ein **Ergebnis** (check result) hat Zeitpunkt,
Erfolg, Statuscode, Dauer und gegebenenfalls den Fehler. Ein **Ausfall** (incident) beginnt
mit dem ersten fehlgeschlagenen Ergebnis nach einem erfolgreichen und endet mit dem nächsten
erfolgreichen. Wird ein Ziel während eines Ausfalls deaktiviert, bleibt der Ausfall offen,
weil niemand mehr prüft, ob das Ziel wieder erreichbar ist.

| Dienst | Aufrufe |
|---|---|
| `api` | `GET/POST /monitors`, `GET/PUT/DELETE /monitors/:id`, `GET /monitors/:id/results`, `GET /incidents` |

Keine Anmeldung und keine Benutzer in Stufe 1. Die Anwendung läuft bis Stufe 3 nur lokal.

**Sicherheit des `checker`:** Er ruft Adressen auf, die jemand eingibt. Erlaubt sind nur
`http` und `https`. Adressen in privaten Netzen lehnt er ab, außer
`ALLOW_PRIVATE_TARGETS=true` ist gesetzt (nötig für die Tests gegen `dummy-target`).

## Von Anfang an

Diese Punkte gelten ab dem ersten Ticket, weil spätere Stufen darauf aufbauen. Mehr wird
nicht vorgebaut.

| Festlegung | Inhalt | Gebraucht in |
|---|---|---|
| Health | `GET /healthz` antwortet 200, sobald der Prozess läuft | Healthchecks, Liveness-Probe |
| Ready | `GET /readyz` antwortet 200 nur, wenn alles erreichbar ist, was der Dienst benutzt (`api`: PostgreSQL; die anderen: PostgreSQL und Redis), sonst 503 | Startreihenfolge, Readiness-Probe |
| Metriken | `GET /metrics` im Prometheus-Format; `checker` zählt Prüfungen nach Ergebnis und misst ihre Dauer | Stufe 4 |
| Version | `GET /version` gibt den Wert von `APP_VERSION` zurück | Releases, Rollouts |
| Logs | eine Zeile JSON je Ereignis auf die Standardausgabe, keine Logdateien | Stufe 4 |
| Konfiguration | nur über Umgebungsvariablen, beim Start geprüft; fehlt eine Pflichtangabe, beendet sich der Dienst mit klarer Meldung | Compose, ConfigMaps |
| Geheimnisse | jede geheime Variable lässt sich wahlweise als Datei übergeben: statt `NAME` die Variable `NAME_FILE` mit dem Pfad | Docker Secrets, Kubernetes Secrets |
| Beenden | bei SIGTERM die laufende Arbeit abschließen, Verbindungen schließen, mit Code 0 enden; ein laufender Prüfauftrag geht nicht verloren: Dauert er länger als 8 Sekunden, bleibt er in der Warteschlange und eine andere Instanz übernimmt ihn | `docker stop`, Rolling Updates |
| Zustand | kein Zustand im Dateisystem eines Dienstes | Skalierung |
| Schema | `api` legt das Datenbankschema beim Start an und bringt es auf Stand; die anderen warten darauf | einfache Starts |

## Umgebungsvariablen

| Variable | Dienste | Bedeutung |
|---|---|---|
| `PORT` | alle Dienste | Port für Health, Ready, Metriken, Version (bei `api` auch die Schnittstelle) |
| `DATABASE_URL` | `api`, `scheduler`, `checker`, `notifier` | Verbindung zu PostgreSQL, geheim |
| `REDIS_URL` | `scheduler`, `checker`, `notifier` | Verbindung zu Redis |
| `CHECK_CONCURRENCY` | `checker` | wie viele Prüfungen eine Instanz gleichzeitig ausführt |
| `RESULT_RETENTION_DAYS` | `scheduler` | optional, nach wie vielen Tagen Ergebnisse gelöscht werden, Standard 30 |
| `ALLOW_PRIVATE_TARGETS` | `checker` | `true` erlaubt Ziele in privaten Netzen, Standard `false` |
| `NOTIFY_WEBHOOK_URL` | `notifier` | Adresse für Meldungen, geheim; fehlt sie, wird nur protokolliert |
| `LOG_LEVEL` | alle Dienste | optional, Standard `info` |
| `APP_VERSION` | alle Dienste | optional, Standard `dev` |

Die verbindliche Liste je Dienst steht in dessen `README.md`.
