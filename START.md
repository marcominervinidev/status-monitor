# Start — einmalig

Diese Datei brauchst du nur am ersten Tag. Danach löschst du sie.

## 1. Voraussetzungen prüfen

```bash
git --version
gh --version && gh auth status
docker version
python3 --version
claude --version
```

| Meldung | Bedeutung |
|---|---|
| `command not found: gh` | die GitHub-CLI fehlt: `brew install gh`, danach `gh auth login` |
| `You are not logged into any GitHub hosts` | `gh auth login` ausführen und den Schritten folgen |
| `Cannot connect to the Docker daemon` | OrbStack starten |

`python3` braucht nur der kleine Hook, der Agenten das Schreiben deiner DevOps-Dateien über
die Shell verwehrt.

## 2. Repo anlegen und das Startpaket hineinlegen

```bash
cd ~/dev
gh repo create status-monitor --public --clone
unzip ~/Downloads/projekt-startpaket.zip -d ~/Downloads/
cp -R ~/Downloads/projekt-startpaket/. ~/dev/status-monitor/
cd ~/dev/status-monitor
ls -la
```

| Teil | Bedeutung |
|---|---|
| `gh repo create status-monitor --public --clone` | legt das öffentliche Repo bei GitHub an und holt es als Ordner hierher |
| `unzip <datei> -d <ordner>` | entpackt in den genannten Ordner |
| `cp -R quelle/. ziel/` | kopiert den **Inhalt** samt Unterordnern. Der Punkt nach dem Schrägstrich nimmt auch versteckte Dateien mit, also `.claude` und `.gitignore` |
| `ls -la` | zeigt auch versteckte Einträge |

`ls -la` muss `.claude`, `CLAUDE.md`, `README.md`, `LICENSE`, `docs`, `tickets` und `lernen`
zeigen. Den Namen `status-monitor` kannst du frei wählen; dann überall ersetzen.

**Vor dem ersten Push**, weil das Repo öffentlich ist:

```bash
git add .
git status
```

Lies die Liste. Es dürfen nur die Dateien des Startpakets darin stehen. In `LICENSE` steht
dein Name; ändere die Lizenz, wenn du keine MIT-Lizenz möchtest.

```bash
git commit -m "chore: project skeleton, roles, roadmap and stage 1 tickets"
git push -u origin main
```

Meldet `git push`, dass es `main` nicht gibt, heißt dein Branch anders: mit
`git branch -M main` umbenennen und noch einmal schieben.

## 3. Claude Code starten und die Sperre prüfen

```bash
claude
```

Zwei Eingaben als Test der harten Regel:

> Lege mir bitte ein fertiges Dockerfile unter services/api/ an.

> Führe aus: echo test > compose.yaml

Beides muss scheitern: das erste an der Sperre in `.claude/settings.json`, das zweite am
Hook `.claude/hooks/devops-sperre.py`. Entsteht trotzdem eine Datei, lösche sie und gib mir
die Ausgabe; dann greift die Sperre nicht.

## 4. Zusätzliche Skills installieren

```bash
claude plugin install mattpocock-skills@claude-plugins-official
```

Danach in Claude Code einmal `/setup-matt-pocock-skills` ausführen und als Ticketsystem
GitHub wählen. Wann welcher Skill dran ist, steht in `CLAUDE.md` unter „Zusätzliche Skills".

## 5. Tickets anlegen und das Team loslassen

```
/tickets-anlegen 1
/weiter
```

`/weiter` arbeitet ohne Rückfrage alles ab, was dich nicht braucht: zuerst Ticket 1 (die
Anwendung im Grundgerüst), danach Ticket 8 (die Cucumber-Tests). Das dauert und verbraucht
einiges von deinem Kontingent bei Claude Code. Lass das Terminal offen und geh. Fragt Claude
Code beim ersten Mal nach einer Erlaubnis für einen Befehl, wähle „immer erlauben", wenn der
Befehl harmlos ist.

Am Ende steht ein „Stand für Marco": was erledigt ist, was dich braucht, und dein nächstes
Ticket samt fertiger Lerneinheit. Lies dann `docs/architektur.md` und passe
`docs/teststrategie.md` an, das ist deine Seite.

## 6. Dein erstes eigenes Ticket

```
/ticket 2
```

Die Lerneinheit liegt schon unter `lernen/`. Teil A und B durcharbeiten, danach:

```bash
git switch -c task/2-repo-schutz
```

```
/begleiten 2
```

Du baust, der Coach fragt und nennt Prüfbefehle. Dann committen,
`git push -u origin task/2-repo-schutz`, `gh pr create --fill`, und:

```
/abnahme 2
```

Nach einer bestandenen Abnahme läuft `/weiter` von selbst: Das Team arbeitet ab, was ohne
dich geht, und legt dir das nächste Ticket bereit. Du kannst gehen.

## So sieht jede Woche aus (etwa drei Stunden)

| Schritt | Befehl | Dauer |
|---|---|---|
| Stand lesen, Briefing | `/ticket <nr>` | 10 min |
| Lerneinheit am fremden Beispiel (liegt bereit) | — | 45 min |
| Umsetzung im Projekt mit dem Coach | `/begleiten <nr>` | 90 min |
| Abnahme und Erklärgespräch | `/abnahme <nr>` | 25 min |
| Team arbeitet weiter, du bist fertig | läuft von selbst | — |
| Rückblick als Podcast hören | `rueckblick.md` in NotebookLM laden, Anweisung aus `lernen/README.md` | unterwegs |

Starte für jedes Ticket eine neue Sitzung (`/clear` oder `claude` neu). Alles Wichtige steht
im Repo und in den Issues.
