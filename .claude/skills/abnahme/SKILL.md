---
description: Nimmt ein Ticket gegen seine Abnahmekriterien ab, führt bei DevOps-Tickets das Erklärgespräch mit Marco und schreibt das Ergebnis ins Issue. Aufruf mit der Ticketnummer, zum Beispiel /abnahme 3.
disable-model-invocation: true
---

Ticketnummer: $ARGUMENTS

1. Lies das Issue (`gh issue view <nr>`) und finde den Branch oder Pull Request dazu. Gibt
   es keinen, frage Marco, welcher Stand geprüft werden soll.
2. Übergib an den Subagenten `pruefer`: den Text des Tickets mit allen Abnahmekriterien und
   den Branch. Der Prüfer ändert nichts.
3. Schreibe seinen Bericht unverändert als Kommentar ins Issue (`gh issue comment <nr>
   --body-file`).
4. Fasse für Marco zusammen: bestanden oder nachbessern, und je Befund eine Zeile, die sagt,
   was nicht stimmt (nicht nur die Nummer).
5. **Erklärgespräch** (nur Label `devops`, nur wenn alle Kriterien erfüllt sind): Marco
   erklärt seinen Diff, nicht du. Gehe die Stellen des Prüfers einzeln durch und stelle je
   Stelle die drei Fragen: Was ändert sich hier? Was würdest du anders bauen? Was musst du
   später darüber wissen? Stimmt eine Antwort nicht, erkläre den Punkt und frage noch einmal
   anders. Trage seine Antworten in Kurzform als zweiten Kommentar im Issue nach.
6. Alles erfüllt und erklärt: Sag Marco, dass er den Pull Request zusammenführen kann, und
   schließe danach das Issue.
7. **Rückblick** (nur Label `devops`): Rufe den Subagenten `trainer` mit seinem zweiten
   Auftrag auf. Gib ihm das Ticket, die Lerneinheit, die Lernnotizen, den Bericht des
   Prüfers und Marcos Antworten aus dem Erklärgespräch. Bringe `rueckblick.md` über einen
   eigenen Pull Request nach `main` und nenne Marco den Pfad.
8. Führe dann von selbst den Ablauf des Skills `weiter` aus: alles abarbeiten, was das Team
   ohne Marco kann, und sein nächstes Ticket mit Lerneinheit vorbereiten. Sag ihm vorher in
   einem Satz, dass er jetzt gehen kann und das Terminal offen lassen soll.

Bei „nachbessern" behebst du nichts selbst. Für Tickets mit dem Label `devops` gilt die
harte Regel aus `CLAUDE.md`; Hilfe gibt der Coach über `/begleiten <nr>`.
