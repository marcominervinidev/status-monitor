# Teststrategie

**Entwurf.** Marco verantwortet diese Seite und passt sie an; der Testdesigner hält sich
daran.

## Stufen

| Stufe | Frage | Werkzeug | Läuft | Ersetzt wird |
|---|---|---|---|---|
| 0 statisch | Baut es, hält es die mechanischen Regeln ein? | TypeScript strict, ESLint, Prettier, `hadolint`, `actionlint`, `gitleaks` | bei jedem Commit und Push | — |
| 1 Unit | Rechnet das Modul richtig? | Vitest neben dem Modul | bei jedem Push | alles außer dem Modul |
| 2 API | Läuft der Weg durch die echte Umgebung? | Cucumber über HTTP gegen den Compose-Stack | im Pull Request | Ziele im Internet (durch `dummy-target`), Webhook |
| 3 Oberfläche | Sieht der Nutzer das Richtige? | Cucumber mit Playwright und axe, nur die wichtigen Wege | im Pull Request | wie Stufe 2 |
| 4 nächtlich | Was Minuten kostet | vollständiger Image-Scan, Build ohne Cache | jede Nacht | — |

## Grundsätze

- Die niedrigste Stufe, die das Verhalten zeigen kann. Keine Dopplung über Stufen hinweg.
- Fehler- und Grenzfälle gehören auf Stufe 1. Stufe 2 beweist den Weg, Stufe 3 bleibt klein.
- Richtwert je Ticket: etwa 80 % der Fälle auf Stufe 1, 15 % auf Stufe 2, höchstens 5 % auf
  Stufe 3.
- Wer den Code schreibt, schreibt nicht dessen Tests.
- Kein Test wird übersprungen, abgeschwächt oder in Quarantäne gestellt. Ein falscher Test
  wird gemeldet und korrigiert.
- Tests kennen keine Adressen und Zugänge; alles kommt aus der Umgebung. Der Exit-Code
  spiegelt das Ergebnis, Berichte liegen in einem einstellbaren Ordner.
- Kein Test spricht mit dem echten Internet.

## Was die Tests vom Betrieb brauchen

Die Tests der Stufen 2 und 3 laufen als Container im Netzwerk der Anwendung. Wie das geht,
wo Berichte und Traces landen und wie die Pipeline mit einem wackligen Test umgeht, ist
Aufgabe des Betriebs und Inhalt eigener Tickets.
