# Lösungen zu Teil B

Alle Lösungen gelten für den Würfel-Dienst im Übungsordner. Die Ausgaben sind echt und gekürzt, wo
nichts anderes dabeisteht.

## 1. Ein Target mit Variable

Oben im `Makefile`, unter `PYTHON ?= python3`:

```make
PORT ?= 8000
```

`start` in die `.PHONY`-Zeile aufnehmen und das Target ergänzen:

```make
start: ## Startet den Dienst, Port mit PORT=9000 ändern
	PORT=$(PORT) $(PYTHON) wuerfel.py
```

```bash
make -n start
make -n start PORT=9000
```

```text
PORT=8000 python3 wuerfel.py
PORT=9000 python3 wuerfel.py
```

In der Zeile kommt `PORT` zweimal vor und meint zwei verschiedene Dinge. `$(PORT)` ist die Variable
von make, make ersetzt sie vor dem Start. `PORT=8000` davor ist die Umgebungsvariable, die der
Prozess `wuerfel.py` bekommt. `?=` setzt den Wert nur, wenn noch keiner da ist; was du auf der
Kommandozeile angibst, gewinnt.

Die Gegenprobe: `make start PORT=9000`, dann in einem zweiten Terminal
`curl http://127.0.0.1:9000/wuerfel`:

```text
{"wurf": 2}
```

Mit Strg+C schickst du dem Prozess das Signal SIGINT („bitte unterbrechen"). Der Dienst fängt es ab,
schreibt `stopped` und endet.

## 2. Ein Target aus zwei anderen

`geheimnisse` und `pruefen` in die `.PHONY`-Zeile aufnehmen, dann:

```make
geheimnisse: ## Durchsucht die ganze Historie nach Geheimnissen
	gitleaks git --redact --no-banner

pruefen: test geheimnisse ## Führt Tests und Geheimnis-Suche nacheinander aus
```

`pruefen` braucht kein eigenes Rezept. `make pruefen` endet mit 0:

```text
python3 -m unittest
...
OK
gitleaks git --redact --no-banner
INF 4 commits scanned.
INF no leaks found
```

`make pruefen PYTHON=false; echo "exit $?"`:

```text
false -m unittest
make: *** [test] Error 1
exit 2
```

Die Suche läuft gar nicht erst, weil make nach der ersten gescheiterten Voraussetzung aufhört.
`Error 1` ist der Exit-Code des Befehls, die 2 ist der von make selbst (`man make`, „EXIT STATUS").
Für Aufrufer wie einen Hook oder eine Pipeline zählt nur: nicht 0. Willst du alle Ergebnisse auf
einmal sehen, macht `make -k pruefen` weiter und endet trotzdem mit 2.

## 3. Der gelöschte Schlüssel

```bash
git clone ~/uebung/wuerfel ~/uebung/klon
cd ~/uebung/klon
sh testgeheimnis.sh > zugang.toml
git add zugang.toml; git commit -m "feat: add access config"
git rm zugang.toml; git commit -m "fix: remove access config"
gitleaks dir --redact --no-banner; echo "exit $?"
gitleaks git --redact --no-banner --verbose; echo "exit $?"
```

```text
INF no leaks found
exit 0
...
RuleID:      github-pat
File:        zugang.toml
Commit:      34f2699...
WRN leaks found: 1
exit 1
```

Der erste Commit ging durch, weil im Klon keine Hooks liegen: `.git/hooks/` wird nicht übertragen,
und `make hooks-install` lief dort noch nicht. `gitleaks dir` schaut auf die Dateien von heute und
findet nichts. `gitleaks git` liest jeden Commit und findet den Schlüssel, obwohl die Datei weg ist.

Im echten Leben gilt ein einmal gepushter Schlüssel als bekannt. Zuerst wird er beim Anbieter
gesperrt und ersetzt, erst danach räumt man die Historie auf.

Zwei Fälle, in denen Werkzeuge fehlen, verhalten sich verschieden. Fehlt gitleaks, endet der Job mit
127 („command not found"), und der Commit wird abgelehnt. Fehlt dagegen lefthook selbst, schreibt
das Hook-Skript nur `Can't find lefthook in PATH`, und der Commit geht **ungeprüft durch**. Ein Hook
ist also eine Hilfe für den Einzelnen, keine Garantie. Dafür braucht es später dieselbe Prüfung noch
einmal in der Pipeline.

## 4. Eine begründete Ausnahme

`.gitleaks.toml` im Übungsordner:

```toml
[extend]
useDefault = true

[[allowlists]]
description = "Erfundene Schlüssel in Testdaten, öffnen nichts"
paths = ['''^testdaten/''']
```

`paths` ist ein regulärer Ausdruck, `^` steht für den Anfang des Pfads. Gegenprobe:

```bash
mkdir testdaten
sh testgeheimnis.sh > testdaten/antwort.txt
git add testdaten; gitleaks git --staged --redact --no-banner; echo "exit $?"
sh testgeheimnis.sh > zugang.toml
git add zugang.toml; gitleaks git --staged --redact --no-banner --verbose; echo "exit $?"
```

```text
INF no leaks found
exit 0
...
File:        zugang.toml
WRN leaks found: 1
exit 1
```

Die Falle ist `useDefault = true`. Lässt du den Abschnitt `[extend]` weg, ersetzt deine Datei die
eingebauten Regeln, statt sie zu ergänzen. Mit denselben zwei Schlüsseln kam dann `no leaks found`
und Exit-Code 0: Der Scanner läuft, prüft aber nichts mehr. Deshalb gehört zu jeder Ausnahme eine
Gegenprobe mit einem Schlüssel, der gefunden werden *muss*.

Halte eine Ausnahme so eng wie möglich und schreibe den Grund in `description`. Räum danach auf:

```bash
git restore --staged zugang.toml testdaten
rm -r zugang.toml testdaten
```
