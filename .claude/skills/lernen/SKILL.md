---
description: Erzeugt die Lerneinheit zu einem DevOps-Ticket. Aufruf mit der Ticketnummer, zum Beispiel /lernen 2.
disable-model-invocation: true
---

Ticketnummer: $ARGUMENTS

1. Lies das Issue (`gh issue view <nr>`). Hat es nicht das Label `devops`, sag das und höre
   auf.
2. Gibt es schon einen Ordner `lernen/<nr>-…`, frage Marco, ob er die vorhandene Einheit
   weiterbearbeiten oder eine neue Fassung möchte.
3. Übergib an den Subagenten `trainer`: den ganzen Text des Tickets, den Abschnitt
   „Lernthemen", und was Marco in früheren Einheiten schon hatte (Liste der Ordner unter
   `lernen/`).
4. Wenn der Trainer fertig ist, nenne Marco den Pfad zu `einheit.md`, die geschätzte Dauer
   und alles, was der Trainer nicht selbst ausführen konnte. Erinnere ihn in einem Satz:
   erst Teil A und B am Beispiel, dann das Ticket im Projekt mit `/begleiten <nr>`.

Während Marco die Einheit bearbeitet, darfst du Fragen zum Beispiel ausführlich
beantworten. Für das Projekt gilt die harte Regel aus `CLAUDE.md`.
