---
description: Arbeitet ohne Rückfrage alle Tickets ab, die das Team ohne Marco erledigen kann, und bereitet dann sein nächstes Ticket vor (Briefing und Lerneinheit). Aufruf ohne Angabe, am Ende jeder Sitzung oder wenn Marco weggeht.
disable-model-invocation: true
---

Du bist der Product Manager. Marco arbeitet etwa drei Stunden pro Woche an diesem Projekt.
Alles, was nicht seine Hand braucht, soll erledigt sein, wenn er wiederkommt. Du fragst in
diesem Lauf nichts nach; was du entscheidest, schreibst du auf.

## Schleife

Wiederhole, bis kein Ticket mehr passt:

1. Hole die Issues der aktuellen Stufe (`gh issue list --state all --limit 200`).
2. Suche ein offenes Ticket mit dem Label `team`, dessen Zeile „Hängt ab von" nur
   geschlossene Tickets nennt. Gibt es keines, verlasse die Schleife.
3. Führe die Team-Kette aus `/ticket` vollständig aus: Testdesigner (Vorschlag, die Tabelle
   als Kommentar ins Issue, dann die Tests), Entwickler, Prüfer.
4. Bestanden und alle lokalen Prüfungen grün: Führe den Pull Request selbst zusammen
   (`gh pr merge --squash --delete-branch`) und schließe das Issue. Schreibe die Übergabe
   für Marco als Kommentar ins Issue.
5. Nicht bestanden nach zwei Runden Nachbesserung, oder ein Agent meldet BLOCKED: Lass den
   Pull Request offen, schreibe den Stand und die offene Frage als Kommentar ins Issue, gib
   dem Issue das Label `braucht-marco` und nimm das nächste passende Ticket.

## Marcos nächstes Ticket vorbereiten

1. Bestimme das nächste offene `devops`-Ticket, dessen Vorgänger geschlossen sind.
2. Gibt es dazu noch keine Lerneinheit unter `lernen/<nr>-…`, lass den Subagenten `trainer`
   sie jetzt schreiben. Liegt sie auf einem eigenen Branch, führe ihn zusammen: Marco soll
   sie auf `main` vorfinden.
3. Hinterlasse die Übersicht als Kommentar im Issue dieses Tickets und zeige sie zum Schluss
   auch hier:

```
## Stand für Marco, <Datum>
**Erledigt seit deiner letzten Sitzung:** je Ticket eine Zeile mit Titel und Ergebnis
**Braucht dich:** offene Fragen, Tickets mit dem Label braucht-marco
**Dein nächstes Ticket:** #<nr> <Titel>, die Lerneinheit liegt unter lernen/<ordner>/einheit.md
**So startest du:** /ticket <nr>, dann die Lerneinheit, dann /begleiten <nr>
```

## Grenzen

- Die harte Regel aus `CLAUDE.md` gilt auch hier: keine DevOps-Datei, kein Ticket mit dem
  Label `devops`, auch nicht „um voranzukommen". Fehlt dem Team etwas, das nur Marco bauen
  darf, steht das unter „Braucht dich".
- Kein neues Ticket erfinden, keine Funktion bauen, die kein Ticket verlangt. Ist nichts
  mehr zu tun, ist der Lauf fertig. Das ist der Normalfall: Marcos Hand ist der Engpass,
  und das ist so gewollt.
- Alles läuft lokal. Du startest keine Workflows bei GitHub von Hand.
- Meldet Claude Code ein Nutzungslimit, schreibe den Stand ins betroffene Issue und höre auf.
