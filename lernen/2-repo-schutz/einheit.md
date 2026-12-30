# Lerneinheit 2: Das Repo schützt sich selbst

Dauer: etwa 45 Minuten. Übungsbeispiel ist ein kleiner Würfel-Dienst, nicht der Status-Monitor.

## 1. Worum es geht

In Ticket 2 baust du zwei Dinge: ein `Makefile` als einzigen Einstieg für alle Befehle und eine
Prüfung, die vor jedem Commit nach Geheimnissen sucht. Das Repo ist öffentlich, ein versehentlich
gepushter Schlüssel wäre für jeden lesbar. Das Team bekommt damit eine Sperre, an die niemand
denken muss, und Befehle, die für alle gleich heißen.

## 2. Theorie

Stell dir vor, du hast einen Zugangsschlüssel in einer Datei und tippst `git commit`. Damit der
Commit scheitert, müssen drei Programme zusammenarbeiten, die nichts voneinander wissen: Git, ein
Hook-Verwalter und ein Scanner. Ihre gemeinsame Sprache ist eine einzige Zahl.

**Der Exit-Code.** Jeder Prozess hinterlässt beim Beenden eine Zahl. `0` heißt „gelungen", alles
andere heißt „nicht gelungen". Du kennst das aus Jenkins: Ein `sh`-Schritt wird rot, weil der
Befehl darin mit einer Zahl ungleich 0 endet, nicht weil Jenkins den Text der Ausgabe versteht.
Genauso arbeitet Kubernetes bei einer `exec`-Probe. Der Text ist für Menschen, der Exit-Code für
Programme.

**Git-Hooks.** Ein Hook ist ein ausführbares Skript, das Git zu einem festen Zeitpunkt startet. Es
liegt in `.git/hooks/`, und sein Dateiname bestimmt den Zeitpunkt. `pre-commit` läuft nach
`git commit`, aber bevor der Commit entsteht. Endet das Skript mit 0, macht Git weiter, sonst
bricht es ab. Einen Haken gibt es: Der Ordner `.git/` gehört zu deiner Arbeitskopie und wird nicht
mit übertragen. Wer klont, bekommt keine Hooks.

**lefthook** schließt diese Lücke. Die Regeln stehen in `lefthook.yml`, einer normalen Datei im
Repo. `lefthook install` legt daraus das Skript in `.git/hooks/` an. Diesen einen Befehl muss jeder
nach dem Klonen selbst ausführen, denn Git startet aus Sicherheitsgründen nichts Fremdes von allein.

**gitleaks** ist der Scanner. Er vergleicht Text mit Mustern bekannter Schlüssel und achtet
zusätzlich auf Entropie, also darauf, wie zufällig eine Zeichenkette aussieht. Findet er etwas,
endet er mit 1. Wichtig ist, *was* er durchsucht: die Historie, also alle Commits, oder nur die
vorgemerkten Änderungen (*staged*, das, was nach `git add` auf den Commit wartet). Vor dem Commit
brauchst du das Zweite. Die Historie prüfst du trotzdem einmal, weil ein Schlüssel in einem alten
Commit öffentlich bleibt, auch wenn die Datei längst gelöscht ist.

**make** ist der Einstieg für Menschen. Ein `Makefile` besteht aus Regeln:

```text
target: voraussetzung
	rezept
```

Das *Target* ist der Name, den du aufrufst. *Voraussetzungen* sind Targets, die vorher laufen. Das
*Rezept* sind Shell-Befehle, jeder mit einem Tabulator eingerückt. Auch make hört auf Exit-Codes:
Scheitert eine Zeile, bricht es ab. Ursprünglich baut make Dateien, deshalb hält es jeden
Target-Namen für einen Dateinamen. `.PHONY` sagt ihm, welche Namen keine Dateien sind.

So entsteht die Kette: gitleaks meldet 1, lefthook gibt 1 weiter, Git bricht ab.

## 3. Befehle lesen und selbst finden

| Frage | Wo es steht |
|---|---|
| Welche Schalter hat make? | `make --help`, `man make` (Exit-Codes unter „EXIT STATUS") |
| Was kann ein Hook, wann läuft er? | `man githooks`, darin mit `/pre-commit` suchen |
| Welche Unterbefehle hat gitleaks? | `gitleaks --help`, dann `gitleaks git --help` |
| Wie heißt ein Schlüssel in `lefthook.yml`? | <https://lefthook.dev/configuration/> |
| Was kann lefthook auf der Kommandozeile? | `lefthook --help`, `lefthook install --help` |

Lies eine Hilfe in dieser Reihenfolge: zuerst die Zeile „Usage", dann die Unterbefehle, zuletzt die
Schalter. In `man` blätterst du mit der Leertaste, `q` beendet.

## 4. A — Vormachen

### Vorbereitung

Du brauchst zwei Programme. Der Installationsbefehl ist vom Trainer **nicht ausgeführt** (er
installiert nichts auf deinem Rechner); beide Pakete gibt es unter diesen Namen bei Homebrew.

```bash
brew install gitleaks lefthook
```

Kopiere das Beispiel aus dem Projektordner heraus, damit kein Repo im Repo entsteht. `~` steht für
dein Home-Verzeichnis, `-R` kopiert den Ordner samt Inhalt. Alles Weitere tippst du im Übungsordner.

```bash
mkdir -p ~/uebung
cp -R ~/dev/status-monitor/lernen/2-repo-schutz/beispiel ~/uebung/wuerfel
cd ~/uebung/wuerfel
git init -b main
git add .
git commit -m "feat: dice service"
```

Die Ausgaben unten stammen von macOS mit GNU make 3.81, gitleaks 8.30.1 und lefthook 2.3.3.
Uhrzeiten, Hashes und Millisekunden sehen bei dir anders aus.

### Schritt 1: Woran erkennt ein Programm, dass ein anderes gescheitert ist?

```bash
python3 -m unittest; echo "exit $?"
python3 -m unittest gibtesnicht; echo "exit $?"
```

| Teil | Bedeutung |
|---|---|
| `python3 -m unittest` | startet das Testmodul, es findet `test_*.py` selbst |
| `;` | danach den nächsten Befehl, egal wie der erste ausging |
| `$?` | Exit-Code des letzten Befehls |

→

```text
Ran 2 tests in 0.000s
OK
exit 0
...
FAILED (errors=1)
exit 1
```

**Das bedeutet:** Die Zahl ist das Ergebnis, der Text nur die Erklärung. `$?` gilt immer nur für den
direkt vorangehenden Befehl, also sofort abfragen.

### Schritt 2: Wie wird aus dem Befehl ein Target?

Lege `Makefile` an. Vor `python3` steht ein **Tabulator**, keine Leerzeichen.

```make
test:
	python3 -m unittest
```

```bash
make test
mkdir test; make test; rmdir test
```

→

```text
python3 -m unittest
...
OK
make: `test' is up to date.
```

**Das bedeutet:** Beim zweiten Mal gibt es einen Ordner namens `test`. make hält ihn für das fertige
Ergebnis und führt keinen Test aus, trotzdem ist der Exit-Code 0. Das ist gefährlich, weil es wie
Erfolg aussieht.

Siehst du stattdessen `Makefile:2: *** missing separator.  Stop.`, hat dein Editor Leerzeichen statt
des Tabulators gesetzt. `cat -et Makefile` macht es sichtbar: Ein Tabulator erscheint als `^I`.

### Schritt 3: Wie zeigt ein Makefile seine eigene Bedienung?

Ersetze den Inhalt:

```make
PYTHON ?= python3

.PHONY: help test

help: ## Zeigt diese Liste
	@grep '^[a-z].*## ' Makefile | sed 's/:.*##/ -/'

test: ## Führt die Unit-Tests aus
	$(PYTHON) -m unittest
```

```bash
make
mkdir test; make test; rmdir test
```

| Teil | Bedeutung |
|---|---|
| `PYTHON ?= python3` | Variable mit Vorgabe, änderbar mit `make test PYTHON=...`; gelesen wird sie mit `$(PYTHON)` |
| `.PHONY: help test` | diese Namen sind keine Dateien, immer ausführen |
| `## ...` | für make ein Kommentar, für uns die Beschreibung |
| `@` | die Befehlszeile selbst nicht ausgeben |
| `grep '^[a-z].*## '` | nur Zeilen, die mit einem Kleinbuchstaben beginnen und `## ` enthalten |
| <code>&#124;</code> | Pipe: Ausgabe links wird Eingabe rechts |
| `sed 's/:.*##/ -/'` | ersetzt alles vom Doppelpunkt bis `##` durch ` -` |

→

```text
help - Zeigt diese Liste
test - Führt die Unit-Tests aus
python3 -m unittest
...
OK
```

**Das bedeutet:** Ohne Angabe führt make das erste Target der Datei aus, deshalb steht `help` oben.
Die Beschreibung steht direkt am Target und kann nicht so leicht veralten wie eine separate Liste.

### Schritt 4: Wer hindert Git am Commit?

Lege `.git/hooks/pre-commit` an:

```sh
#!/bin/sh
echo "Hook sagt nein"
exit 1
```

Erst ohne, dann mit Ausführungsrecht:

```bash
git add Makefile; git commit -m "chore: add make targets"
chmod +x .git/hooks/pre-commit; ls -l .git/hooks/pre-commit
echo "Der Wuerfel hat sechs Seiten." > notiz.txt
git add notiz.txt; git commit -m "docs: add note"; echo "exit $?"
```

| Teil | Bedeutung |
|---|---|
| `#!/bin/sh` | erste Zeile eines Skripts: mit diesem Programm ausführen |
| `chmod +x` | Dateirecht „ausführbar" setzen, bei `ls -l` als `x` sichtbar |
| `>` | Umleitung: Ausgabe in eine Datei schreiben statt ins Terminal |

→

```text
hint: The '.git/hooks/pre-commit' hook was ignored because it's not set as executable.
[main a09b4ab] chore: add make targets
-rwxr-xr-x  1 ...  .git/hooks/pre-commit
Hook sagt nein
exit 1
```

**Das bedeutet:** Der Hook braucht drei Dinge: den richtigen Namen, das Ausführungsrecht und einen
Exit-Code. Räum auf und hole den Commit nach:

```bash
rm .git/hooks/pre-commit
git commit -m "docs: add note"
```

### Schritt 5 (Selbst finden): Wie sucht gitleaks nur in den vorgemerkten Änderungen?

Das Skript im Beispiel setzt einen erfundenen, wertlosen Schlüssel zusammen. Merke ihn vor und lass
gitleaks die Historie durchsuchen:

```bash
sh testgeheimnis.sh > zugang.toml
git add zugang.toml
gitleaks git --redact --no-banner --verbose; echo "exit $?"
```

→

```text
INF 3 commits scanned.
INF no leaks found
exit 0
```

Der Schlüssel ist vorgemerkt, wird aber nicht gefunden: Durchsucht wurden nur fertige Commits. Finde
mit `gitleaks git --help` den fehlenden Schalter, bevor du weiterliest.

**Antwort:** `--staged` („good for pre-commit").

```bash
gitleaks git --staged --redact --no-banner --verbose; echo "exit $?"
```

| Teil | Bedeutung |
|---|---|
| `git` | Unterbefehl: über Git suchen (`dir` sucht in Dateien) |
| `--staged` | nur das, was nach `git add` auf den Commit wartet |
| `--redact` | Fund in der Ausgabe schwärzen, damit er nicht in Protokollen landet |
| `--no-banner` | ohne Logo |
| `--verbose` | zeigt je Fund Regel, Datei und Zeile |

→

```text
RuleID:      github-pat
File:        zugang.toml
Line:        1
WRN leaks found: 1
exit 1
```

**Das bedeutet:** Derselbe Scanner gibt je nach Suchbereich eine andere Antwort. „no leaks found"
heißt nur: nicht dort, wo ich gesucht habe.

### Schritt 6: Wie kommt der Scanner in den Hook?

Lege `lefthook.yml` an:

```yaml
pre-commit:
  jobs:
    - name: gitleaks
      run: gitleaks git --staged --redact --no-banner --verbose
```

Ergänze im `Makefile` `hooks-install` in der `.PHONY`-Zeile und unten dieses Target:

```make
hooks-install: ## Richtet die Git-Hooks nach dem Klonen ein
	lefthook install
```

```bash
make hooks-install
git commit -m "feat: add access config"; echo "exit $?"
```

→

```text
lefthook install
› sync hooks: pre-commit
...
│ gitleaks › exit status 1
  RuleID:      github-pat
  File:        zugang.toml
✗ 1 failed · 701ms
exit 1
```

**Das bedeutet:** Das ist die Kette aus der Theorie: gitleaks 1, lefthook 1, kein Commit. Mit
`cat .git/hooks/pre-commit` siehst du, dass lefthook nur ein Skript wie deines aus Schritt 4
angelegt hat.

### Schritt 7: Was kostet der Hook, wenn alles in Ordnung ist?

Nimm den Schlüssel aus der Vormerkung und lösche ihn:

```bash
git restore --staged zugang.toml; rm zugang.toml
git add Makefile lefthook.yml
time git commit -m "chore: scan staged changes for secrets"
```

| Teil | Bedeutung |
|---|---|
| `git restore --staged <datei>` | macht `git add` rückgängig, die Datei selbst bleibt |
| `time <befehl>` | misst die Laufzeit, `total` ist die gefühlte Wartezeit |

→

```text
│ gitleaks
  INF no leaks found
✓ 1 passed · 678ms
[main 53cbc9c] chore: scan staged changes for secrets
... 0.858 total
```

**Das bedeutet:** Ein Commit ohne Hook dauerte im selben Beispiel 0,03 Sekunden, der Hook kostet
also unter einer Sekunde. Das ist wichtig, denn eine langsame Prüfung wird irgendwann umgangen.

## 5. B — Nachmachen

Weiter in `~/uebung/wuerfel`. Schau erst danach in `loesung.md`.

1. **Ein Target mit Variable.** `make start` startet den Dienst (`python3 wuerfel.py`) auf Port
   8000, `make start PORT=9000` auf Port 9000. Das Target erscheint in `make help`.
   *Hinweis:* `wuerfel.py` liest die Umgebungsvariable `PORT`. In der Shell gibst du sie einem
   einzelnen Befehl mit, indem du `NAME=wert` davorschreibst. `make -n start` zeigt, was laufen
   würde, ohne es zu tun.
2. **Ein Target aus zwei anderen.** `make pruefen` führt erst die Tests aus und durchsucht dann mit
   gitleaks die ganze Historie. Sage vorher voraus, was bei `make pruefen PYTHON=false` geschieht
   (`false` ist ein Programm, das nichts tut und mit 1 endet), und prüfe es.
   *Hinweis:* Voraussetzungen stehen rechts vom Doppelpunkt.
3. **Der gelöschte Schlüssel.** Klone das Übungsrepo mit `git clone ~/uebung/wuerfel ~/uebung/klon`.
   Committe dort eine `zugang.toml` aus `testgeheimnis.sh`, lösche sie mit `git rm` und committe
   das ebenfalls. Warum ging der erste Commit durch? Findet gitleaks den Schlüssel noch?
   *Hinweis:* Vergleiche `gitleaks dir` mit `gitleaks git`, beide mit `--redact`.
4. **Eine begründete Ausnahme** (wenn noch Zeit ist). In `~/uebung/wuerfel` soll ein erfundener
   Schlüssel unter `testdaten/antwort.txt` erlaubt sein, überall sonst nicht.
   *Hinweis:* gitleaks liest `.gitleaks.toml` im Repo. Suche in seiner README nach `useDefault` und
   `[[allowlists]]`, und prüfe, dass ein Schlüssel in `zugang.toml` weiterhin auffällt.

## 6. C — Transfer

Beantworte diese Fragen für dich, bevor du mit dem Ticket beginnst:

1. Welche Dateien aus dem Übungsordner haben im Projekt ein Gegenstück, und welche entstehen erst
   durch einen Befehl und gehören deshalb nicht ins Repo?
2. Das Projekt hat mehrere Bausteine mit eigenen Tests. Welchen Exit-Code muss dein Target liefern,
   wenn der erste rot und der letzte grün ist, und wie beweist du das?
3. Welcher Suchbereich von gitleaks gehört zu „Commit wird abgelehnt", welcher zu „die Historie
   besteht"?
4. Woran merkt jemand nach dem Klonen, dass die Hooks fehlen, und was muss er deshalb in der README
   lesen?
5. Wie erzeugst du für die Abnahme einen Testschlüssel, ohne dass er in einer Datei des öffentlichen
   Repos landet?

Bei der Umsetzung begleitet dich der Coach: `/begleiten 2`.

## Zum Weiterlesen

- GNU make: [Rule Introduction](https://www.gnu.org/software/make/manual/html_node/Rule-Introduction.html)
  (Target, Voraussetzung, Rezept) und
  [Errors in Recipes](https://www.gnu.org/software/make/manual/html_node/Errors.html) (Exit-Codes);
  im selben Handbuch das Kapitel „Phony Targets". Es beschreibt die neueste Version, macOS liefert
  3.81 mit.
- Git: [githooks](https://git-scm.com/docs/githooks), Abschnitt „pre-commit"
- lefthook: [Configuration](https://lefthook.dev/configuration/), Seite
  [jobs](https://lefthook.dev/configuration/jobs/)
- gitleaks: [README](https://github.com/gitleaks/gitleaks#configuration), Abschnitt „Configuration"
