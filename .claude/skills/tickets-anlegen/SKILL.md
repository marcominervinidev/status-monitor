---
description: Legt aus der Ticketdatei einer Stufe die GitHub Issues an. Aufruf mit der Nummer der Stufe, zum Beispiel /tickets-anlegen 1.
disable-model-invocation: true
---

Stufe: $ARGUMENTS

Lege die Tickets aus `tickets/stufe-<stufe>.md` als GitHub Issues an.

1. Prüfe mit `gh auth status` und `gh repo view`, dass die GitHub-CLI angemeldet ist und das
   Repo ein Remote hat. Wenn nicht, erkläre Marco in zwei Sätzen, was fehlt, und höre auf.
2. Prüfe mit `gh issue list --state all --limit 200`, welche Tickets es schon gibt. Lege
   kein Ticket doppelt an (Vergleich über den Titel).
3. Lege die Labels `team`, `devops` und `stufe-<stufe>` an, falls sie fehlen
   (`gh label create`).
4. Lege je Abschnitt `## Ticket …` ein Issue an: Titel aus der Überschrift, der ganze
   Abschnitt als Text, dazu die Labels. Halte die Reihenfolge der Datei ein, damit die
   Nummern der Issues zur Reihenfolge passen.
5. Zeige Marco am Ende eine Tabelle: Issue-Nummer, Titel, Label.

Ändere den Inhalt der Tickets dabei nicht.
