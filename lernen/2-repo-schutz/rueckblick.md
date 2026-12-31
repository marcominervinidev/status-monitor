# Rückblick 2: Das Repo schützt sich selbst

## Worum es ging

Der Status-Monitor prüft in festen Abständen, ob Webadressen erreichbar sind. Der Quellcode liegt in einem öffentlichen Repository. Ein Zugangsschlüssel, der dort landet, gilt ab diesem Moment als bekannt. Ihn später zu löschen, hilft nicht, denn in der Historie bleibt er lesbar. Das Repository sollte sich deshalb vor jedem Commit selbst prüfen. Außerdem sollte es einen einzigen Einstieg für alle Befehle geben.

## Die Konzepte

Die erste Idee ist der Exit-Code. Jedes Programm hinterlässt beim Beenden eine Zahl: Null heißt gelungen, alles andere heißt gescheitert. Das ist wie eine Ampel zwischen Leuten, die verschiedene Sprachen sprechen. So arbeiten Werkzeuge zusammen, die nichts voneinander wissen.

Die zweite Idee ist der Git-Hook, ein Skript, das Git zu einem festen Zeitpunkt startet. Der Hook namens pre-commit steht wie ein Türsteher vor dem Commit: Endet er nicht mit Null, entsteht der Commit nicht. Hooks werden beim Klonen aber nicht mitgeliefert. Darum stehen die Regeln in einer normalen Datei im Repository, und das Werkzeug lefthook richtet daraus den Hook ein.

Die dritte Idee ist der Suchbereich. Der Scanner gitleaks sucht nach Mustern bekannter Schlüssel. Er kann die fertigen Commits durchsuchen oder nur das, was mit git add vorgemerkt ist. Wer beim Verlassen des Hauses den Schlüssel sucht, muss in die Tasche schauen, nicht ins Fotoalbum. „Nichts gefunden“ heißt immer nur: nicht dort, wo gesucht wurde.

Die vierte Idee ist make. Ein Makefile gleicht einer Speisekarte: Man bestellt einen Namen, und die Küche kennt das Rezept. Ein solcher Name heißt Target. Hinter seinem Doppelpunkt stehen die Voraussetzungen, also Targets, die vorher laufen. So muss sich niemand merken, wie die Tests in jedem Ordner gestartet werden.

## Was Marco gebaut hat

Der Hook ruft gitleaks mit zwei wichtigen Schaltern auf. Mit „staged“ prüft gitleaks nur die vorgemerkten Änderungen, mit „redact“ schwärzt es einen gefundenen Schlüssel in der Ausgabe. Findet gitleaks etwas, meldet es eine Eins, lefthook gibt den Fehler weiter, und Git bricht ab. Der Befehl make hooks-install richtet den Hook nach dem Klonen einmalig ein. Beim Commit selbst ist make nicht beteiligt.

Im Makefile hat jeder der sechs Bausteine ein eigenes Test-Target, und das Target test fasst sie zusammen. Die Alternative wäre ein einziges Target für alles gewesen. Marco blieb bei der längeren Fassung: Sie macht mehr Schreibarbeit, zeigt aber sofort, welcher Baustein scheitert.

Ein ganzer Commit samt Hook dauerte rund 0,6 Sekunden. Auch die bisherige Historie wurde vollständig durchsucht, ohne Fund.

## Wo es gehakt hat

Der lehrreichste Stolperstein war ein Hook, der grün meldete und nicht schützte. Am Ende der Befehlszeile stand noch ein echo, das nur Text ausgibt und selbst gelingt. Damit verdeckte es den Fehler von gitleaks. Sichtbar macht so etwas nur ein Commit mit einem erfundenen Schlüssel, der abgelehnt werden muss.

Später fehlte kurz der Schalter „staged“. Marco hat ihn vor dem nächsten Commit zurückgeholt, mit der falschen Fassung ist der Hook also nie gelaufen. Sie hätte den ersten Commit mit Schlüssel durchgelassen und erst den zweiten abgelehnt.

Im Makefile fehlte ein Baustein in der Sammelliste. Dafür standen dort zunächst zwei Testordner, die eine laufende Anwendung brauchen. Solche Lücken zeigt make mit dem Schalter n, denn damit gibt es die Befehle nur aus, statt sie auszuführen. Auch die Zeile „Phony“ war auskommentiert. Sie sagt make, welche Namen keine Dateien sind. Fehlt sie, überspringt make ein Target ohne Voraussetzungen, sobald eine gleichnamige Datei existiert. Das Sammel-Target test arbeitet seine Voraussetzungen trotzdem ab.

Schließlich geriet beim Einfügen ein Stück Befehl in die deutsche README. Der Hook sucht Schlüssel, keine kaputten Texte. Dagegen hilft git diff mit dem Schalter „staged“, der genau zeigt, was in den Commit kommt.

## Die Brücke

In Kubernetes kehrt der Exit-Code ständig wieder. Eine Probe vom Typ exec führt einen Befehl im Container aus und wertet nur dessen Zahl: Null heißt gesund. Auch ein Job zählt einen Pod nur dann als erfolgreich, wenn dessen Container mit Null enden. Stürzt ein Container ab und startet neu, zeigt kubectl describe pod den letzten Exit-Code. Bei der Fehlersuche in der CKA-Prüfung ist das eine gute erste Spur.

Der Hook hat ebenfalls einen Verwandten, die Admission Controller. Sie prüfen eine Änderung, bevor der Cluster sie speichert. Der Unterschied: Sie laufen auf dem Server, nicht auf dem eigenen Rechner.

## Fünf Fragen zum Mitdenken

Warum reicht es nicht, dass der Hook grün meldet? Grün heißt nur, dass der letzte Befehl mit Null endete. Erst ein erfundener Schlüssel, der abgelehnt wird, beweist den Schutz.

Wie kommt ein Schlüssel trotz Hook ins Repository? Jemand überspringt den Hook mit dem Schalter no-verify oder hat ihn nach dem Klonen nie eingerichtet. Deshalb folgt später eine Prüfung auf dem Server.

Was geschieht, wenn gitleaks auf dem Rechner fehlt? Der Hook scheitert, und der Commit wird abgelehnt. Das hat der Prüfer bei der Abnahme belegt.

Was macht make, wenn ein Baustein rot ist? Es bricht dort ab, und die folgenden Bausteine laufen nicht mehr. Mit dem Schalter k laufen die übrigen weiter, der Exit-Code bleibt aber ungleich Null, auch das hat der Prüfer belegt.

Warum genügt es nicht, einen Schlüssel in einem neuen Commit zu löschen? Der alte Commit enthält ihn weiterhin, und jeder kann ihn lesen. Zuerst wird der Schlüssel gesperrt und ersetzt, danach räumt man die Historie auf.

## Was als Nächstes kommt

In Ticket 3 baut Marco für den Dienst api ein gehärtetes Image, also ein kleines, sicheres Container-Image, das zur Vorlage für die übrigen Dienste wird.
