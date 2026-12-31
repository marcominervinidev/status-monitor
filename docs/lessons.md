# Lessons

Eine Zeile je Fehler eines Agenten oder Korrektur von Marco, beim ersten Auftreten. Eine
Regel entsteht erst beim zweiten Auftreten und nur, wenn keine Prüfung (Hook, Lint, Pipeline)
den Fehler abfängt. Beim dritten Auftreten: klären, warum die Regel nicht gegriffen hat.

Marcos eigene Lernnotizen stehen nicht hier, sondern als Kommentare in den Tickets.

| Datum | Was passiert ist | Was wir daraus machen | Zum wievielten Mal |
|---|---|---|---|
| 2026-12-30 | Ein Ziel, das mit Status 101 antwortet, hielt eine Prüfung für immer fest; nach zehn davon stand der ganze `checker`, `/readyz` blieb 200. Unit-Tests und Entwickler hatten nur normale Gegenstellen bedacht, erst der Prüfer fand es. | Test mit Gegenstellen, die nie fertig werden; das Zeitlimit gilt unabhängig vom Verhalten der Verbindung | 1 |
| 2026-12-31 | Im Erklärgespräch zu Ticket 2 hat der Product Manager eine Frage zu `.PHONY` mit falscher erwarteter Antwort gestellt: Ein Sammel-Target arbeitet seine Voraussetzungen auch dann ab, wenn es eine Datei mit seinem Namen gibt. | Die erwartete Antwort vor der Frage einmal ausprobieren | 1 |
| 2026-12-31 | Der Schutz-Hook für DevOps-Dateien hat mehrmals rein lesende Befehle abgelehnt, sobald ein geschützter Dateiname und eine Umleitung im selben Befehl standen. | Zum Lesen das Read-Werkzeug nehmen; den Hook ändert nur Marco | 1 |
