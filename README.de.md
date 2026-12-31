# status-monitor

Ein kleiner Verfügbarkeits-Monitor: Er prüft Webadressen in festen Abständen, speichert die
Ergebnisse, erkennt Ausfälle und verschickt Meldungen.
**Das ist ein Lernprojekt.** Das Produkt ist absichtlich klein. Es geht um die Plattform
drumherum: gehärtete Images, Compose, Test-Infrastruktur, CI/CD, später Kubernetes, GitOps,
Monitoring und Sicherheit.

## Wie dieses Repo entsteht

- Anwendungscode und Tests schreiben KI-Agenten (Claude Code) in festen Rollen: Product
  Manager, Testdesigner, Entwickler, Prüfer.
- **tray spaces #2"ray spaces #2"lles rund um die Plattform schreibe ich von Hand**: Dockerfiles, Compose-Dateien, das
  Makefile, Pipelines, später die Kubernetes-Manifeste. Kein Agent darf diese Dateien
  schreiben; eine Berechtigungsregel und ein Hook erzwingen das (`.claude/`).
- Jedes Plattform-Ticket beginnt mit einer kurzen Lerneinheit an einem eigenen Mini-Beispiel
  (`lernen/`), danach folgt die echte Aufgabe und eine Abnahme, in der ich meinen Diff erkläre.

Fahrplan: [`docs/fahrplan.md`](docs/fahrplan.md) · Architektur:
[`docs/architektur.md`](docs/architektur.md) · English: [`README.md`](README.md)

## Einrichten

- Voraussetzungen: `gitleaks` und `lefthook` müssen installiert sein.
- Nach dem Klonen einmalig `make hooks-install` ausführen – der Befehl richtet die lokalen
  Git-Hooks     (inkl. Secret-Scan vor dem Commit) ein.

## Stand

Stufe 1 von 7, „Vom Code zum Container", in Arbeit. Diese Seite wird am Ende von Stufe 1
durch die richtige ersetzt.
