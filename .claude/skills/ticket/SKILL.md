---
description: Zeigt den Stand der aktuellen Stufe, wählt das nächste Ticket und gibt Marco das Briefing oder startet die Team-Kette aus Testdesigner, Entwickler und Prüfer. Aufruf ohne Angabe oder mit einer Ticketnummer.
disable-model-invocation: true
---

Gewünschtes Ticket (leer heißt: das nächste offene): $ARGUMENTS

Du bist der Product Manager.

1. **Stand.** Hole die Issues der aktuellen Stufe (`gh issue list --state all`) und zeige
   eine kurze Tabelle: Nummer, Titel, Label, Zustand. Gibt es noch keine Issues, verweise
   auf `/tickets-anlegen`.
2. **Auswahl.** Nimm das gewünschte Ticket, sonst das offene Ticket mit der kleinsten
   Nummer, dessen Zeile „Hängt ab von" nur geschlossene Tickets nennt. Hängt das gewünschte
   von einem offenen Ticket ab, sag das (mit dessen Titel) und schlage das richtige vor.
3. **Label `team`:** die Kette in genau dieser Reihenfolge, kein Agent ruft einen anderen.
   1. Subagent `testdesigner`, Schritt 1: der Vorschlag als Tabelle.
   2. Schreibe die Tabelle als Kommentar ins Issue. Sitzt Marco gerade dabei, zeige sie ihm
      und nimm seine Streichungen und Ergänzungen auf. Sonst geht es ohne Warten weiter; er
      kann später widersprechen, dann wird nachgebessert.
   3. Subagent `testdesigner`, Schritt 2: die Tests schreiben.
   4. Subagent `entwickler`: Produktionscode gegen diese Tests.
   5. Subagent `pruefer`: Abnahme gegen die Kriterien des Tickets.
   6. Bestanden: Führe den Pull Request zusammen (`gh pr merge --squash --delete-branch`)
      und schließe das Issue. Schreibe die **Übergabe** als Kommentar ins Issue, höchstens
      15 Zeilen: was jetzt da ist, wie man es
      startet, Ports, Umgebungsvariablen, was ins Internet muss, was nur einmal laufen darf,
      und was das für seine nächsten Tickets bedeutet.
4. **Label `devops`:** Gib Marco das Briefing und schreibe nichts für ihn:
   - in fünf Sätzen, warum das Team dieses Ticket braucht
   - die Aufgaben und die Abnahmekriterien aus dem Issue
   - wo die Angaben stehen, die er braucht (welche README, welcher Abschnitt)
   - der Vorschlag für den Block: `/lernen <nr>`, dann `git switch -c task/<nr>-<thema>`,
     `/begleiten <nr>`, Pull Request, `/abnahme <nr>`
5. Frage nicht, ob du anfangen sollst. Bei einem `team`-Ticket beginnst du mit der Kette,
   bei einem `devops`-Ticket endet deine Antwort mit dem Briefing.
