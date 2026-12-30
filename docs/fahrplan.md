# Fahrplan

Eine Anwendung, die über das Jahr wächst. Im Detail geplant wird immer nur die aktuelle
Stufe; die späteren Zeilen sind Absicht, kein Auftrag. Termine sind Richtwerte, der CKA und
die folgenden Prüfungen haben Vorrang.

**Aktuelle Stufe: 1**

| Stufe | Was entsteht | Was Marco dabei lernt | Richtwert |
|---|---|---|---|
| 1 · Vom Code zum Container | Ein gehärtetes Image je Baustein, die ganze Anwendung mit einem Befehl über Compose, Arbeiter skaliert, Tests in Containern, Pipeline, Images mit Version in einer Registry | Mehrstufige Images ohne root, Netzwerke nach Bedarf, Volumes, Secrets als Datei, Healthchecks, Skalierung, Test-Container, Git-Hooks, GitHub Actions, Schwachstellen-Scan | Dezember 2026 bis etwa März 2027 |
| 2 · Auf Kubernetes | Dieselbe Anwendung im Cluster, am Ende als Helm-Chart | Deployments, Services, ConfigMaps, Secrets, Probes, Requests und Limits, ServiceAccount mit knappen Rechten, Volumes, Network Policies, Ingress, Helm | ab Ende Januar, Hauptteil nach dem CKA |
| 3 · Cloud und GitOps | Cluster bei einem Cloud-Anbieter, Domain mit TLS, Auslieferung über Argo CD | Betrieb außerhalb des Laptops, automatische Auslieferung | Frühjahr 2027 |
| 4 · Monitoring und Lasttests | Prometheus, Grafana, zentrale Logs, Alarme, Lasttests mit k6; die Arbeiter skalieren nach Länge der Warteschlange | Kapazität, Autoscaling unter Last, Dashboards | danach |
| 5 · Sicherheit | Image-Scans, Pod Security, Richtlinien, Secrets-Verwaltung, Audit | Absicherung nach Stand der Technik | Sommer 2027 |
| 6 · Service Mesh | Istio: mTLS zwischen den Diensten, Canary-Auslieferung | fortgeschrittener Betrieb | danach |
| 7 · Agenten-Testteam | Test-Agenten in Rollen als Container im Cluster, mit Playwright MCP | KI-gestütztes Testen im Betrieb | wenn Stufe 5 steht |

## Regeln für den Übergang

- Eine Stufe ist fertig, wenn ihr letztes Ticket (die Stufen-Abnahme) bestanden ist.
- Vor der nächsten Stufe steht eine Befragung (`/grill-with-docs`): Marco entscheidet die
  offenen Fragen der Stufe, bevor Tickets entstehen. Daraus schreibt der Product Manager
  `tickets/stufe-<n>.md` im Format von Stufe 1 und stimmt die Datei mit Marco ab. Erst dann
  werden Issues angelegt.
- Marco arbeitet etwa drei Stunden pro Woche, also ein eigenes Ticket pro Woche. Die Agenten
  sind immer vor ihm fertig; das Tempo der Stufe bestimmt allein seine Hand.
- Ab Stufe 3 kann ein zweites Repo nur für die Cluster-Konfiguration dazukommen. Das wird
  dann entschieden.
- Was eine spätere Stufe von der Anwendung braucht, steht in `architektur.md` unter „Von
  Anfang an". Sonst wird nichts vorgebaut.
