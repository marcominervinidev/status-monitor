# Tickets Stufe 1 — Vom Code zum Container

Vierzehn Tickets. Ziel der Stufe: Ein Befehl startet die ganze Anwendung, jede Änderung
läuft durch eine Pipeline, und fertige Images liegen mit Versionsnummer in einer Registry.

Tickets mit `team` erledigen Testdesigner, Entwickler und Prüfer im Hintergrund, ohne auf
Marco zu warten. Tickets mit `devops` erledigt Marco, je Ticket ein Arbeitsblock von 2,5 bis
3 Stunden mit Lerneinheit vorweg; bei drei Stunden pro Woche ist das ein Ticket pro Woche.
Die Zeile „Hängt ab von" legt die Reihenfolge fest. Ticket 16 kam später dazu; seine Nummer
folgt der des Issues bei GitHub.

Ticket 7 ist der erste Kandidat zum Verschieben, wenn die Zeit vor der CKA-Prüfung knapp
wird.

## Ticket 1: Anwendung im Grundgerüst

**Label:** team

**Hängt ab von:** nichts

**Ziel:** Die vier Dienste und die Oberfläche existieren, laufen lokal ohne Container und
erfüllen `docs/architektur.md`.

**Aufgaben**
- Dienste `api`, `scheduler`, `checker`, `notifier` mit dem Ablauf aus der Architektur
- Oberfläche `web`: Übersicht der Ziele mit Zustand, Verlauf eines Ziels, Ausfälle, Ziel
  anlegen und ändern
- alle Punkte aus „Von Anfang an" in jedem Dienst
- Unit-Tests je Baustein
- `README.md` je Baustein mit der Übergabe-Tabelle für den Betrieb

**Abnahmekriterien**
1. Jeder Baustein lässt sich mit den Befehlen aus seiner README bauen und starten.
2. Ein angelegtes Ziel wird im eingestellten Abstand geprüft; Ergebnisse erscheinen in der
   Oberfläche.
3. Wechselt ein Ziel von erreichbar auf nicht erreichbar, entsteht ein Ausfall, und der
   `notifier` protokolliert eine Meldung; beim Wechsel zurück endet der Ausfall.
4. Zwei Instanzen von `checker` gleichzeitig führen keinen Auftrag doppelt aus.
5. `/healthz`, `/readyz`, `/metrics`, `/version` antworten in jedem Dienst wie festgelegt;
   `/readyz` liefert 503, solange PostgreSQL oder Redis fehlt.
6. Fehlt eine Pflichtvariable, endet der Dienst mit einer Meldung, die die Variable nennt.
   Jede geheime Variable funktioniert auch als `NAME_FILE`.
7. Nach SIGTERM endet jeder Dienst innerhalb von 10 Sekunden mit Code 0; ein laufender
   Prüfauftrag geht dabei nicht verloren.
8. Der `checker` lehnt andere Protokolle als `http` und `https` ab und Ziele in privaten
   Netzen, solange `ALLOW_PRIVATE_TARGETS` nicht `true` ist.
9. Linter, Typprüfung und Unit-Tests laufen in jedem Baustein grün.
10. Im Repo liegt keine DevOps-Datei aus `CLAUDE.md`.

## Ticket 2: Das Repo schützt sich selbst

**Label:** devops

**Hängt ab von:** nichts

**Ziel:** Das Repo ist öffentlich. Vor jedem Commit prüft es sich selbst auf Geheimnisse,
und es gibt einen einzigen Einstieg für alle Befehle.

**Aufgaben**
- `Makefile` mit einem Target `help`, das alle Targets mit Beschreibung auflistet, und
  einem Target, das die Unit-Tests aller Bausteine ausführt
- `lefthook.yml` mit einem Pre-Commit-Hook, der `gitleaks` auf die vorgemerkten Änderungen
  laufen lässt; ein Target `hooks-install`
- `.gitleaks.toml` nur, falls eine Ausnahme nötig ist, mit Begründung

**Abnahmekriterien**
1. `make` ohne Angabe und `make help` zeigen die Liste der Targets mit je einem Satz.
2. Ein Commit, der eine Zeile wie ein Zugangsschlüssel enthält, wird abgelehnt.
3. Ein normaler Commit dauert durch den Hook weniger als 10 Sekunden länger.
4. Die bisherige Historie des Repos besteht einen vollständigen Lauf von `gitleaks`.
5. Die README nennt in zwei Zeilen, wie man die Hooks nach dem Klonen einrichtet.

**Lernthemen:** Aufbau eines Makefiles (Target, Voraussetzung, Rezept, `.PHONY`, Variablen),
Git-Hooks und wo sie liegen, `gitleaks`, Exit-Codes als Sprache zwischen Werkzeugen.

## Ticket 3: Gehärtetes Image für den Dienst api

**Label:** devops

**Hängt ab von:** Ticket 1 (Anwendung im Grundgerüst), Ticket 2 (Makefile)

**Ziel:** Der erste Dienst läuft als kleines, sicheres Image. Dieses Dockerfile wird die
Vorlage für die übrigen.

**Aufgaben**
- `services/api/Dockerfile`, mehrstufig: bauen in einer Stufe, ausführen in einer zweiten,
  schlanken
- `services/api/.dockerignore`
- den Container gegen PostgreSQL im selben Docker-Netzwerk starten und prüfen
- Targets im `Makefile` für Bauen und Prüfen des Images

**Abnahmekriterien**
1. `docker build` läuft ohne Fehler durch, `hadolint` meldet nichts.
2. Das fertige Image enthält weder TypeScript-Quellen noch Entwicklungs-Abhängigkeiten,
   keine Shell und keinen Paketmanager, oder die README begründet die Abweichung.
3. Der Prozess läuft unter einer festen Benutzer-ID ungleich 0.
4. Das Image ist kleiner als 250 MB.
5. Jedes Basis-Image hat ein festes Versions-Tag, nicht `latest`.
6. Eine Änderung nur am Quellcode baut ohne neue Installation der Abhängigkeiten.
7. Mit den Variablen aus der README gestartet, antwortet `/readyz` mit 200. Das Passwort
   der Datenbank kommt dabei aus einer Datei, nicht aus einer Variablen im Klartext.
8. `docker stop` beendet den Container in unter 10 Sekunden.
9. `node_modules`, `.git` und `.env` gelangen nicht in den Build-Kontext.

**Lernthemen:** Schichten und Build-Cache, mehrstufiger Build, Wahl des Basis-Images
(vollständig, slim, distroless), `USER` und feste Benutzer-ID, `COPY` und `.dockerignore`,
`CMD` in Exec-Form und Signale, eigenes Docker-Netzwerk und Namensauflösung, `hadolint`.

## Ticket 4: Images für scheduler, checker und notifier

**Label:** devops

**Hängt ab von:** Ticket 3 (Image api)

**Ziel:** Jeder Dienst hat sein Image nach dem Muster aus Ticket 3.

**Aufgaben**
- Dockerfile und `.dockerignore` für `scheduler`, `checker`, `notifier`
- prüfen, was sich zwischen den vier Dockerfiles wirklich unterscheidet, und das in der
  README festhalten
- alle vier Dienste mit PostgreSQL und Redis in einem Docker-Netzwerk von Hand starten

**Abnahmekriterien**
1. Die Kriterien 1 bis 6 und 8 bis 9 aus Ticket 3 gelten für alle drei neuen Images.
2. Von Hand gestartet, prüfen die Dienste ein angelegtes Ziel: In den Logs des `checker`
   steht das Ergebnis.
3. Zwei Container von `checker` gleichzeitig teilen sich die Aufträge.
4. Die README nennt die Unterschiede der vier Dockerfiles in höchstens fünf Zeilen.

**Lernthemen:** Transfer des Musters, Build-Argumente statt kopierter Dateien, mehrere
Container von Hand verbinden (`docker network`, `docker run --network`), Logs lesen und
filtern.

## Ticket 5: Image für die Oberfläche mit nginx

**Label:** devops

**Hängt ab von:** Ticket 3 (Image api)

**Ziel:** Die Oberfläche wird von einem Webserver ausgeliefert, der `/api` an den Dienst
`api` weiterleitet.

**Aufgaben**
- `web/Dockerfile`: bauen mit Node, ausliefern mit nginx
- `web/nginx.conf`: statische Dateien, Rückfall auf `index.html`, Weiterleitung von `/api`
- `web/.dockerignore`

**Abnahmekriterien**
1. Das Image enthält kein Node und keinen Quellcode, nur die gebauten Dateien.
2. nginx läuft nicht als root und hört auf Port 8080.
3. `hadolint` meldet nichts; das Basis-Image hat ein festes Tag.
4. Mit den übrigen Containern in einem Netzwerk gestartet: Die Oberfläche lädt, ein Ziel
   lässt sich anlegen und erscheint mit seinem Zustand.
5. Ein direkter Aufruf einer Unterseite (neu laden) liefert die Anwendung, nicht 404.
6. Der Webserver verrät seine Version nicht im Antwortkopf.

**Lernthemen:** nginx als Webserver und Reverse Proxy (`location`, `proxy_pass`,
`try_files`), unprivilegierter nginx, Ports unter 1024, Antwortköpfe prüfen mit `curl -I`.

## Ticket 6: Die ganze Anwendung mit Compose

**Label:** devops

**Hängt ab von:** Ticket 4 (Images der Dienste), Ticket 5 (Image web)

**Ziel:** Ein Befehl startet PostgreSQL, Redis, vier Dienste und die Oberfläche in der
richtigen Reihenfolge, mit Netzwerken nach Bedarf.

**Aufgaben**
- `compose.yaml` mit allen sieben Bausteinen
- Netzwerke so schneiden, dass jeder Baustein nur erreicht, was er braucht; nur `checker`
  und `notifier` kommen ins Internet
- benannte Volumes für PostgreSQL und Redis
- Healthcheck für jeden Baustein, Startreihenfolge über den Zustand „healthy"
- Geheimnisse als Dateien (Compose `secrets`), übrige Einstellungen über `.env`; im Repo
  liegt nur `.env.example` ohne Geheimnisse
- Targets `up`, `down`, `logs`, `ps` im `Makefile`

**Abnahmekriterien**
1. `make up` endet mit Code 0, alle Bausteine sind „healthy".
2. Nach außen ist nur Port 8080 von `web` veröffentlicht.
3. `web` erreicht weder PostgreSQL noch Redis; `api` erreicht das Internet nicht.
4. Daten überleben `make down` und `make up`; ein eigenes Target entfernt auch die Volumes.
5. `docker compose config` zeigt kein Passwort im Klartext; `.env` und der Ordner der
   Geheimnisse sind nicht im Repo.
6. Wird PostgreSQL gestoppt, meldet `api` sich über `/readyz` als nicht bereit.
7. Jedes Image hat einen Namen und ein Tag, das sich über eine Variable setzen lässt.

**Lernthemen:** Aufbau einer Compose-Datei, Netzwerke (`internal`) und Namensauflösung,
Volumes, `healthcheck`, `depends_on` mit Bedingung, `secrets`, Variablen und `.env`,
`docker compose` im Alltag (`ps`, `logs`, `exec`, `config`).

## Ticket 7: Betrieb in Compose — skalieren, begrenzen, neu starten

**Label:** devops

**Hängt ab von:** Ticket 6 (Compose)

**Ziel:** Die Anwendung verhält sich unter Last und bei Störungen vorhersehbar.

**Aufgaben**
- `checker` mit mehreren Instanzen betreiben, `scheduler` nachweislich nur mit einer
- Neustart-Regeln, CPU- und Speichergrenzen je Baustein
- Dateisystem der Container nur lesbar, wo es geht; überflüssige Rechte entziehen
- drei Störungen durchspielen und im Ticket festhalten, was passiert: ein `checker` wird
  hart beendet, Redis startet neu, ein Dienst überschreitet seine Speichergrenze

**Abnahmekriterien**
1. Mit drei Instanzen von `checker` verteilen sich die Aufträge; keiner läuft doppelt.
2. Ein zweiter `scheduler` lässt sich nicht versehentlich starten, oder die README erklärt,
   warum es nicht schadet.
3. Jeder Baustein hat eine Speicher- und eine CPU-Grenze und eine Neustart-Regel.
4. Die Dienste laufen mit nur lesbarem Dateisystem und ohne zusätzliche Linux-Rechte.
5. Nach jeder der drei Störungen ist die Anwendung ohne Eingriff wieder „healthy"; das
   Ticket enthält je Störung die beobachteten Logzeilen.

**Lernthemen:** horizontale Skalierung und was sie voraussetzt, Einzelgänger-Dienste,
Neustart-Regeln, cgroups (Grenzen für CPU und Speicher), OOM-Kill erkennen, `read_only`,
`cap_drop`, `no-new-privileges`. Die Begriffe kehren in Kubernetes wieder.

## Ticket 8: Cucumber-Tests für API und Oberfläche

**Label:** team

**Hängt ab von:** Ticket 1 (Anwendung im Grundgerüst)

**Ziel:** Es gibt Tests gegen die laufende Anwendung, die Marco später in Container bringt.
Sie entstehen im Hintergrund, sobald die Anwendung steht.

**Aufgaben**
- Hilfsdienst `tests/fixtures/dummy-target`, schaltbar auf erreichbar, kaputt, langsam
- API-Tests unter `tests/api` mit Cucumber über HTTP
- Oberflächentests unter `tests/e2e` mit Cucumber und Playwright für die Hauptwege (Ziel
  anlegen, Ausfall sehen, Ausfall endet), dazu eine axe-Prüfung je Seite
- je Ordner eine `README.md` mit Startbefehl, Variablen und dem Ort der Berichte

**Abnahmekriterien**
1. Beide Suiten laufen grün gegen die lokal gestarteten Dienste (Befehle aus den READMEs),
   mit `dummy-target` als Ziel. Die Compose-Umgebung kommt später von Marco.
2. Keine Adresse und kein Port ist fest eingetragen; kein Test spricht mit dem Internet.
3. Der Exit-Code ist 0 bei Erfolg und ungleich 0 bei einem fehlgeschlagenen Szenario.
4. Berichte (JUnit und HTML) entstehen in einem Ordner, der sich über eine Variable setzen
   lässt.
5. Kein Szenario wartet eine feste Zeit; die Tests kommen mit vorhandenen Daten zurecht.

## Ticket 9: API-Tests und Hilfsdienst im Container

**Label:** devops

**Hängt ab von:** Ticket 6 (Compose), Ticket 8 (Cucumber-Tests)

**Ziel:** Die API-Tests laufen ohne lokale Installation, als Container im Netzwerk der
Anwendung, gegen ein Ziel, das wir selbst steuern.

**Aufgaben**
- Images für `tests/fixtures/dummy-target` und `tests/api`
- beide als Bausteine in Compose, die nicht mit der Anwendung starten, sondern nur auf
  Aufruf (Profil oder zweite Compose-Datei)
- der `checker` darf im Testlauf Ziele im privaten Netz prüfen, im normalen Betrieb nicht
- Berichte landen auf dem Host in `reports/`; ein Target `test-api`

**Abnahmekriterien**
1. `make test-api` startet die Tests gegen die laufende Umgebung; der Exit-Code entspricht
   dem Testergebnis.
2. `make up` ohne Zusatz startet weder Tests noch `dummy-target`.
3. Der Bericht liegt nach dem Lauf auf dem Host und gehört nicht root.
4. Die Tests sprechen die Dienste über ihre Namen im Netzwerk an, nicht über `localhost`.
5. Im normalen Betrieb bleibt `ALLOW_PRIVATE_TARGETS` aus; das zeigt `docker compose config`.

**Lernthemen:** Container für einmalige Aufgaben (`run --rm`), Profile und zusammengesetzte
Compose-Dateien, Bind Mounts und Dateirechte (Benutzer-ID im Container und auf dem Host),
Exit-Codes in Shell und Makefile.

## Ticket 10: Oberflächentests im Container

**Label:** devops

**Hängt ab von:** Ticket 9 (API-Tests im Container)

**Ziel:** Cucumber mit Playwright läuft im Container gegen `web`.

**Aufgaben**
- `tests/e2e/Dockerfile` auf Basis des offiziellen Playwright-Images
- Test-Baustein in Compose wie in Ticket 9; ein Target `test-e2e` und eines für beide Suiten
- HTML-Bericht, Accessibility-Ergebnis und bei Fehlern Trace und Screenshot auf dem Host

**Abnahmekriterien**
1. Die Kriterien 1 bis 4 aus Ticket 9 gelten entsprechend.
2. Die Version des Playwright-Images passt zur Version in `package.json`; die README sagt,
   wie man beide gemeinsam anhebt.
3. Bei einem absichtlich gebrochenen Szenario liegt ein Trace vor, der sich öffnen lässt.
4. Ein Target führt beide Suiten nacheinander aus und scheitert, wenn eine scheitert.

**Lernthemen:** fertige Images mit Browsern, Versionen im Gleichschritt halten, Browser im
Container (gemeinsamer Speicher, Benutzer), Artefakte aus Containern holen.

## Ticket 11: Pipeline für Pull Requests

**Label:** devops

**Hängt ab von:** Ticket 10 (Oberflächentests im Container)

**Ziel:** Jeder Pull Request wird geprüft, gebaut, getestet und gescannt. Die Pipeline tut
nichts, was nicht auch lokal mit einem Befehl geht.

**Aufgaben**
- Workflow für Pull Requests: statische Prüfungen (`hadolint`, `actionlint`, `gitleaks`,
  Linter), Unit-Tests, Images als Matrix bauen, Compose-Umgebung starten, beide Test-Suiten
- Testberichte und Traces als Artefakte des Laufs, auch bei Fehlschlag
- Schwachstellen-Scan der Images
- ein Target `ci-local`, das dieselben Prüfungen lokal ausführt; die Jobs der Pipeline
  rufen Make-Targets auf, statt die Befehle zu wiederholen
- ein abschließender Job, der allein als Pflichtprüfung dient; Branch-Regel für `main`

**Abnahmekriterien**
1. Ein Pull Request mit einem gebrochenen Test wird rot, einer ohne grün.
2. Ein neuer Push bricht den laufenden Lauf desselben Pull Requests ab.
3. Die Berichte beider Suiten lassen sich am Lauf herunterladen.
4. Der Scan lässt die Pipeline scheitern, wenn es behebbare Lücken der Stufe HIGH oder
   CRITICAL gibt.
5. Ein zweiter Lauf ohne Änderungen ist durch Caches messbar schneller als der erste.
6. Jede Action ist auf einen Commit festgelegt; der Workflow hat die kleinsten nötigen
   Rechte (`permissions`) und kein Geheimnis im Klartext.
7. `main` nimmt nur Pull Requests an, deren Pflichtprüfung grün ist.
8. `make ci-local` liefert lokal dasselbe Ergebnis wie die Pipeline. Es gibt keinen
   zeitgesteuerten Lauf, und reine Doku-Änderungen lösen keinen Build der Images aus.

**Lernthemen:** Aufbau eines Workflows (Auslöser, Jobs, Schritte, Matrix), Unterschiede zu
Jenkins, `concurrency`, Caches, Artefakte, Scan mit Trivy, Actions pinnen, `permissions`,
Branch-Regeln.

## Ticket 12: Images mit Version in die Registry

**Label:** devops

**Hängt ab von:** Ticket 11 (Pipeline)

**Ziel:** Aus einem Git-Tag entstehen Images mit derselben Versionsnummer in der
GitHub-Registry, und Abhängigkeiten bleiben von selbst aktuell.

**Aufgaben**
- Workflow, der bei einem Tag `v*` alle Images baut und veröffentlicht
- Tags: die Version und der Commit; die Version gelangt als `APP_VERSION` in den Container
- Compose kann wahlweise lokal bauen oder die veröffentlichten Images ziehen
- Dependabot für Actions, Basis-Images und npm; `CODEOWNERS`

**Abnahmekriterien**
1. Ein Git-Tag `v0.1.0` erzeugt je Baustein ein Image mit dem Tag `0.1.0` in der Registry.
2. `/version` jedes Dienstes aus diesen Images antwortet `0.1.0`.
3. Die Images tragen Labels mit Quelle (Repo) und Commit.
4. Die Anmeldung an der Registry nutzt den Token des Laufs mit den kleinsten nötigen Rechten.
5. Auf einem frischen Klon startet die Anwendung mit den veröffentlichten Images, ohne zu
   bauen.
6. Dependabot öffnet Pull Requests, die durch dieselbe Pipeline laufen.

**Lernthemen:** Registry, Tags und Digests, Versionierung, Build-Argumente und Labels,
Rechte von Tokens in Workflows, automatische Aktualisierung von Abhängigkeiten.

## Ticket 13: README, Architekturbild und Abnahme der Stufe

**Label:** devops

**Hängt ab von:** Ticket 12 (Registry)

**Ziel:** Ein Fremder versteht das Projekt in fünf Minuten und startet es in zwei.

**Aufgaben**
- `README.md` (englisch) und `README.de.md`: was das ist, Architekturbild, Start, Tests,
  Pipeline, wie das Team aus Mensch und Agenten arbeitet, was als Nächstes kommt
- ein Abschnitt „Decisions": fünf Entscheidungen dieser Stufe, je mit Begründung und der
  verworfenen Alternative
- Aufräumen: keine toten Dateien, keine auskommentierten Reste

**Abnahmekriterien**
1. Frischer Klon, nur Docker und `make` installiert: Die Befehle aus der README starten die
   Anwendung und beide Test-Suiten.
2. Das Architekturbild zeigt Bausteine, Netzwerke, veröffentlichte Ports und was ins
   Internet darf.
3. Jede der fünf Entscheidungen kann Marco mündlich in zwei Sätzen begründen.
4. Die Pipeline auf `main` ist grün, und es gibt ein veröffentlichtes Release.
5. Alle Tickets der Stufe sind geschlossen.

**Lernthemen:** keine neue Lerneinheit. Der Trainer stellt stattdessen zehn
Wiederholungsfragen quer durch die Stufe.

## Ticket 16: Alte Prüfergebnisse löschen

**Label:** team

**Hängt ab von:** Ticket 1 (Anwendung im Grundgerüst)

**Ziel:** Prüfergebnisse werden nach einer einstellbaren Frist gelöscht, damit die Datenbank
nicht dauerhaft wächst. Ein Ziel mit einem Abstand von 60 Sekunden erzeugt 1.440 Ergebnisse
am Tag, also gut 500.000 im Jahr.

**Aufgaben**
- der `scheduler` löscht beim Start und danach stündlich Ergebnisse, die älter als die
  Frist sind; er läuft ohnehin nur in einer Instanz
- neue Variable `RESULT_RETENTION_DAYS`, optional, 1 bis 3650, Standard 30 Tage
- Variable in der README des `scheduler` und in `docs/architektur.md` nachtragen, dieses
  Ticket in `tickets/stufe-1.md` aufnehmen

**Abnahmekriterien**
1. Ergebnisse, die älter als die Frist sind, verschwinden ohne Eingriff; jüngere bleiben.
2. Ohne Angabe gilt eine Frist von 30 Tagen. Bei einem ungültigen Wert endet der Dienst beim
   Start mit einer Meldung, die die Variable nennt.
3. Das zuletzt gespeicherte Ergebnis jedes Ziels (höchste `id`) bleibt immer erhalten, auch
   bei inaktiven Zielen. Zustand in der Oberfläche und Erkennung von Ausfällen ändern sich
   durch das Löschen nicht.
4. Ausfälle werden nie gelöscht, auch wenn ihre Ergebnisse schon fort sind.
5. Gelöscht wird in kleinen Portionen: Während 500.000 alte Ergebnisse entfernt werden,
   stellt der `scheduler` jede Prüfung höchstens 2 Sekunden nach ihrer Fälligkeit ein.
6. Jeder Lauf, der etwas löscht, schreibt eine Logzeile mit der Anzahl, auch wenn er
   abgebrochen wird.
7. SIGTERM während des Löschens beendet den Dienst innerhalb von 10 Sekunden mit Code 0 und
   ohne die Logzeile „stopping took too long"; der nächste Lauf macht weiter.
8. Linter, Typprüfung und Unit-Tests laufen in jedem geänderten Baustein grün.
