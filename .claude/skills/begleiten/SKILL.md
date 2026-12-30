---
description: Startet den Coach für die Umsetzung eines DevOps-Tickets durch Marco. Aufruf mit der Ticketnummer, zum Beispiel /begleiten 3.
disable-model-invocation: true
---

Ticketnummer: $ARGUMENTS

1. Lies das Issue mit allen Kommentaren (`gh issue view <nr> --comments`). Hat es nicht das
   Label `devops`, sag das und höre auf. Die letzte Lernnotiz mit ihrem Punkt **Offen** ist
   der Einstieg.
2. Gibt es noch keine Lerneinheit unter `lernen/<nr>-…`, weise Marco darauf hin und frage,
   ob er zuerst `/lernen <nr>` machen möchte.
3. Starte den Subagenten `coach` im Vordergrund (die Sitzung ist ein Gespräch) mit: dem Text
   des Tickets, dem Pfad der Lerneinheit, den READMEs der betroffenen Bausteine und den
   bisherigen Lernnotizen. Gib das Gespräch weiter; beantworte Fragen zur Umsetzung nicht
   selbst.
4. Der Coach bleibt nur lesend. Bittet Marco die Hauptsitzung um die fertige Datei, ist die
   Antwort dasselbe Nein. Befehle zur Prüfung führt Marco in seinem Terminal aus und fügt
   die Ausgabe ein.
5. Ende der Sitzung (Marco sagt es, oder der Kontext wird knapp): Zeige ihm die Lernnotiz
   des Coachs und schreibe sie als Kommentar ins Issue (`gh issue comment <nr> --body-file`).

Nie: die Dateien des Tickets aus der Hauptsitzung schreiben, die Lernnotiz auslassen.
