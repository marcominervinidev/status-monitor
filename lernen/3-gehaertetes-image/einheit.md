# Lerneinheit 3: Ein kleines, sicheres Image

Dauer: etwa 55 Minuten, davon 10 für die Theorie und 45 für A und B. Übungsbeispiel ist ein
Besucherzähler in Python mit Redis, nicht der Status-Monitor.

## 1. Worum es geht

In Ticket 3 verpackst du den ersten Dienst, `api`, in ein Image, das nur enthält, was er zum Laufen
braucht. Ein kleines Image ohne Shell und ohne root-Rechte gibt einem Angreifer wenig in die Hand
und lässt sich schnell verteilen. Dein Dockerfile wird die Vorlage für die übrigen Dienste, deshalb
lohnt es sich, hier jede Zeile begründen zu können.

## 2. Theorie

Ein Image ist ein Stapel aus **Schichten**. Anweisungen wie `COPY` und `RUN` legen je eine neue
Schicht mit den geänderten Dateien obenauf. Was einmal in einer Schicht liegt, bleibt darin: Löschst
du eine Datei weiter oben, ist sie nur verdeckt, nicht weg.

Docker hebt fertige Schichten auf und benutzt sie wieder, das ist der **Build-Cache**. Bei `COPY`
vergleicht es den Inhalt der Dateien, bei `RUN` den Text des Befehls. Passt eine Schicht nicht mehr,
werden sie und alle folgenden neu gebaut. Daraus folgt eine Reihenfolge: oben, was sich selten
ändert (Pakete), unten, was sich ständig ändert (dein Code).

Bevor Docker baut, bekommt es den **Build-Kontext**, den Ordner am Ende von `docker build … .`. Alles
darin kann per `COPY` ins Image geraten, auch ein Passwort. Die Datei `.dockerignore` nimmt Pfade
davon aus. Sie hat mit `.gitignore` nichts zu tun, Docker liest nur seine eigene Datei.

Zum Bauen braucht man Werkzeug, zum Laufen nicht. Der **mehrstufige Build** trennt das: Jedes `FROM`
beginnt eine neue Stufe. In der ersten installierst und prüfst du, die letzte wird das Image. Sie
übernimmt mit `COPY --from=<stufe>` nur ausgewählte Ergebnisse, der Rest bleibt zurück.

Damit ist die Frage, worauf die letzte Stufe steht, also welches **Basis-Image** du nimmst. Es gibt
drei Größenordnungen, hier am Beispiel Python:

| Art | Größe | Was drin ist |
|---|---|---|
| vollständig (`3.12.3-bookworm`) | 1,02 GB | Debian mit Compilern und Entwicklungspaketen |
| slim (`3.13.11-slim-trixie`) | 143 MB | knappes Debian, aber mit Shell und Paketmanager |
| distroless (`python3-debian13`) | 72,8 MB | nur Python und seine Bibliotheken, keine Shell, kein Paketmanager |

Der Teil hinter dem Doppelpunkt ist das **Tag**, ein Etikett, das der Herausgeber auch umkleben kann.
`latest` zeigt morgen auf etwas anderes als heute, eine volle Versionsnummer praktisch nicht. Ganz
fest ist nur der **Digest** (`@sha256:…`), eine Prüfsumme über den Inhalt.

Ohne weitere Angabe läuft der Prozess im Container als **root**, Benutzer-ID 0. Bricht jemand in die
Anwendung ein, hat er damit im Container alle Rechte. `USER` legt eine andere ID fest. Nimm eine
Zahl, keinen Namen: Kubernetes kann bei `runAsNonRoot: true` nur einer Zahl ansehen, dass sie nicht
0 ist.

Bleibt das Ende. `docker stop` schickt dem Prozess mit der Nummer 1 das Signal **SIGTERM** („bitte
beenden"), wartet und schickt dann **SIGKILL**, das niemand abfangen kann. Kubernetes macht es beim
Löschen eines Pods genauso. Wer Prozess 1 ist, entscheidet die Schreibweise von `CMD`. In der
**Shell-Form** (`CMD python zaehler.py`) ist es meist eine Shell, und die reicht das Signal nicht
weiter. In der **Exec-Form** (`CMD ["python", "zaehler.py"]`) ist es deine Anwendung. Prozess 1 hat
noch eine Eigenheit: Ein SIGTERM, für das er keine Behandlung eingerichtet hat, verpufft.

Der rote Faden: Ins Image kommt nur, was zur Laufzeit gebraucht wird, und was läuft, bekommt nur die
Rechte, die es braucht.

## 3. Befehle lesen und selbst finden

| Frage | Wo es steht |
|---|---|
| Welche Schalter haben Bauen, Starten, Stoppen? | `docker build --help`, `docker run --help`, `docker stop --help` |
| Was tut eine Anweisung im Dockerfile? | [Dockerfile reference](https://docs.docker.com/reference/dockerfile/), Abschnitte `COPY`, `USER`, `CMD`, „Shell and exec form" |
| Wie schreibt man Muster in `.dockerignore`? | [Build context](https://docs.docker.com/build/concepts/context/#dockerignore-files) |
| Was bedeutet eine Meldung wie `DL3025`? | [README von hadolint](https://github.com/hadolint/hadolint), Tabelle „Rules" |
| Welche Variablen kennt ein fertiges Image? | seine Seite auf Docker Hub |

`docker run --help` ist lang. Mit `docker run --help | grep network` siehst du nur passende Zeilen:
Die Pipe `|` reicht die Ausgabe links als Eingabe nach rechts, `grep` filtert.

## 4. A — Vormachen

### Vorbereitung

**hadolint** prüft Dockerfiles. Der Installationsbefehl ist vom Trainer **nicht ausgeführt**. Die
hadolint-Ausgaben unten stammen aus dem Container-Image `hadolint/hadolint:v2.15.1`.

**Ins Terminal:**

```bash
brew install hadolint
mkdir -p ~/uebung
cp -R ~/dev/status-monitor/lernen/3-gehaertetes-image/beispiel ~/uebung/zaehler
cd ~/uebung/zaehler
git init -b main
mkdir geheim
echo 'nur-zur-uebung' > geheim/redis-passwort.txt
python3 -m venv .venv
```

`>` schreibt die Ausgabe in eine Datei. `.venv` ist ein Ordner mit lokal installierten
Python-Paketen, ein typischer Fall von „groß und gehört nicht ins Image".

`zaehler.py` hat zwei Endpunkte: `/besuch` zählt in Redis hoch, `/bereit` antwortet 200, wenn Redis
erreichbar ist, sonst 503. In `requirements.txt` stehen die Pakete für den Betrieb, in
`requirements-dev.txt` zusätzlich das Prüfwerkzeug ruff.

So liest du die Schritte: **In die Datei** heißt, der Block ist der ganze Inhalt der Datei. **Ins
Terminal** heißt, er gehört nur dorthin. Alles mit `echo "exit $?"` ist zum Hinsehen und kommt nie
in eine Datei. Die Ausgaben sind gekürzt; Größen, Zeiten und Hashes weichen bei dir ab.

### Schritt 1: Was steckt in einem Image, das einfach nur funktioniert?

**In die Datei `Dockerfile.naiv`** (sie bleibt bis zum Schluss dein schlechtes Beispiel):

```dockerfile
FROM python:3.13.11-slim-trixie
WORKDIR /app
COPY . .
RUN pip install -r requirements-dev.txt
CMD python zaehler.py
```

**Ins Terminal:**

```bash
docker build -f Dockerfile.naiv -t zaehler:naiv .
docker images zaehler
docker run --rm zaehler:naiv id
docker run --rm zaehler:naiv cat geheim/redis-passwort.txt
```

| Teil | Bedeutung |
|---|---|
| `-f Dockerfile.naiv` | diese Datei statt `Dockerfile` |
| `-t zaehler:naiv` | Name und Tag für das Ergebnis |
| `.` | der Build-Kontext: der aktuelle Ordner |
| `--rm` | Container nach dem Ende löschen |
| `id` | ersetzt für diesen Start das `CMD`; zeigt, wer man ist |

→

```text
zaehler:naiv      203MB
uid=0(root) gid=0(root) groups=0(root)
nur-zur-uebung
```

**Das bedeutet:** Der Build ist grün, das Ergebnis trotzdem schlecht: Der Prozess ist root, und das
Passwort liegt für jeden lesbar im Image.

### Schritt 2: Wie bleibt das Geheimnis draußen?

**In die Datei `.dockerignore`:**

```text
.git/
.venv/
geheim/
```

**Ins Terminal:**

```bash
docker build --progress=plain -f Dockerfile.naiv -t zaehler:naiv . 2>&1 | grep context:
docker run --rm zaehler:naiv cat geheim/redis-passwort.txt; echo "exit $?"
```

| Teil | Bedeutung |
|---|---|
| `--progress=plain` | Ausgabe als einfacher Text statt als sich ändernde Anzeige |
| `2>&1` | Docker schreibt den Fortschritt auf die Fehlerausgabe (Kanal 2); so kommt sie in Kanal 1 und damit durch die Pipe |

→

```text
#5 transferring context: 263B 0.2s done
cat: geheim/redis-passwort.txt: No such file or directory
exit 1
```

**Das bedeutet:** Vorher wurden an dieser Stelle 11,07 MB übertragen, jetzt fast nichts. Was nicht im
Kontext ist, kann auch ein unvorsichtiges `COPY . .` nicht einpacken.

### Schritt 3: Warum installiert er alles neu, obwohl ich nur eine Zeile geändert habe?

**Ins Terminal** (`>>` hängt an eine Datei an, statt sie zu überschreiben):

```bash
echo '# Test' >> zaehler.py
docker build --progress=plain -f Dockerfile.naiv -t zaehler:naiv . 2>&1 | grep -E 'COPY|RUN|CACHED|DONE'
```

→

```text
#7 [3/4] COPY . .
#7 DONE 0.1s
#8 [4/4] RUN pip install -r requirements-dev.txt
#8 DONE 16.8s
```

Jetzt die bessere Reihenfolge. **In die Datei `Dockerfile`:**

```dockerfile
FROM python:3.13.11-slim-trixie
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY zaehler.py .
CMD ["python", "zaehler.py"]
```

**Ins Terminal:** einmal bauen, Code ändern, noch einmal bauen.

```bash
docker build -t zaehler:einstufig .
echo '# Noch ein Test' >> zaehler.py
docker build --progress=plain -t zaehler:einstufig . 2>&1 | grep -E 'COPY|RUN|CACHED|DONE'
```

→

```text
#8 [4/5] RUN pip install --no-cache-dir -r requirements.txt
#8 CACHED
#9 [5/5] COPY zaehler.py .
#9 DONE 0.2s
```

**Das bedeutet:** `CACHED` heißt wiederverwendet. Im ersten Fall steckt der Code in derselben Schicht
wie die Paketliste, also macht jede Codezeile die Installation ungültig. Im zweiten hängt die
Installation nur noch an `requirements.txt`.

### Schritt 4: Hört der Dienst auf `docker stop`?

Erst die Shell-Form. **Ins Terminal:**

```bash
docker run -d --name zaehler zaehler:naiv
docker logs zaehler
```

Wiederhole `docker logs zaehler`, bis `listening on 8000` erscheint. Erst dann:

```bash
docker top zaehler -o pid,uid,args
time docker stop -t 10 zaehler
docker logs zaehler
docker ps -a --filter name=zaehler --format '{{.Names}} {{.Status}}'
docker rm zaehler
```

| Teil | Bedeutung |
|---|---|
| `-d` | im Hintergrund starten |
| `docker top … -o pid,uid,args` | Prozesse des Containers, von außen gesehen; braucht im Image kein Programm |
| `stop -t 10` | 10 Sekunden zwischen SIGTERM und SIGKILL warten |
| `ps -a --filter … --format …` | auch beendete Container, nur dieser, nur diese Felder |

→

```text
4414   0   /bin/sh -c python zaehler.py
4464   0   python zaehler.py
10.638 total
listening on 8000, pid 6, uid 0
zaehler Exited (137) Less than a second ago
```

Wiederhole beide Blöcke mit `zaehler:einstufig`, das die Exec-Form benutzt. →

```text
5892   0   python zaehler.py
0.890 total
listening on 8000, pid 1, uid 0
SIGTERM received
stopped
zaehler Exited (0) Less than a second ago
```

**Das bedeutet:** Bei der Shell-Form ist die Shell Prozess 1, und der Dienst erfährt nichts vom
Signal. 137 ist 128 + 9, also durch Signal 9 (SIGKILL) getötet. Der Beweis für ein sauberes Ende ist
**Exit-Code 0**, nicht die Zeit.

Zwei Fallen, in die der Trainer selbst gelaufen ist:

- **Falsches Grün:** Laut Doku wartet `docker stop` ohne `-t` 10 Sekunden. Auf dem Testrechner kam
  SIGKILL ohne `-t` schon nach drei bis fünf Sekunden (Grund nicht geklärt). „Unter 10 Sekunden"
  war damit erfüllt, obwohl der Dienst getötet wurde. Gib `-t` an und sieh auf den Exit-Code.
- **Falsches Rot:** Wer stoppt, bevor `listening` im Log steht, bekommt auch bei der Exec-Form 137.
  Die Anwendung hat ihre Signalbehandlung dann noch nicht eingerichtet.

### Schritt 5: Wie bleibt das Werkzeug zurück?

**In die Datei `Dockerfile`** (ersetzt den Inhalt):

```dockerfile
FROM python:3.13.11-slim-trixie AS bauen
WORKDIR /app
COPY requirements.txt requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt \
 && pip install --no-cache-dir --target /pakete -r requirements.txt
COPY zaehler.py test_zaehler.py ./
RUN ruff check . && python -m unittest

FROM gcr.io/distroless/python3-debian13:nonroot
WORKDIR /app
COPY --from=bauen /pakete /pakete
COPY --from=bauen /app/zaehler.py ./
ENV PYTHONPATH=/pakete
USER 65532
CMD ["zaehler.py"]
```

| Teil | Bedeutung |
|---|---|
| `AS bauen` | Name der ersten Stufe |
| `\` am Zeilenende | der Befehl geht in der nächsten Zeile weiter |
| `--target /pakete` | nur die Betriebspakete, in einen eigenen Ordner, der sich mitnehmen lässt |
| `PYTHONPATH` | sagt Python, wo dieser Ordner liegt |
| `USER 65532` | der Benutzer, den distroless für „nicht root" vorsieht |
| `CMD ["zaehler.py"]` | ohne `python`, denn das Basis-Image bringt `ENTRYPOINT ["/usr/bin/python3.13"]` mit, und `CMD` wird angehängt |

**Ins Terminal:**

```bash
docker build -t zaehler:schlank .
docker images zaehler
docker run --rm --entrypoint python3 zaehler:schlank -c 'import os; print(os.getuid(), os.listdir("/app"), os.listdir("/pakete"))'
```

→

```text
zaehler:einstufig   158MB
zaehler:naiv        192MB
zaehler:schlank     79.6MB
65532 ['zaehler.py'] ['redis-8.2.1.dist-info', 'redis']
```

**Das bedeutet:** ruff, die Tests und pip haben beim Bauen gearbeitet und fehlen im Ergebnis. Scheitert
ein Test, scheitert der Build. Beide Stufen benutzen Python 3.13: Was in der einen installiert wird,
muss in der anderen laufen können.

### Schritt 6 (Selbst finden): Ist wirklich keine Shell im Image?

**Ins Terminal:**

```bash
docker run --rm zaehler:schlank sh; echo "exit $?"
```

→

```text
/usr/bin/python3.13: can't open file '/app/sh': [Errno 2] No such file or directory
exit 2
```

Das sieht nach „keine Shell" aus, ist aber kein Beleg. `sh` wurde an den Entrypoint angehängt, Python
suchte also ein Skript dieses Namens. Suche in `docker run --help` den Schalter, der den Entrypoint
ersetzt, bevor du weiterliest. Tipp: `| grep -i entry`.

**Antwort:** `--entrypoint` („Overwrite the default ENTRYPOINT"). Er steht vor dem Image, die
Argumente dahinter. Du hast ihn in Schritt 5 schon benutzt.

```bash
docker run --rm --entrypoint sh zaehler:schlank -c 'echo Shell da'; echo "exit $?"
docker run --rm --entrypoint sh zaehler:naiv -c 'echo Shell da'; echo "exit $?"
```

→

```text
… exec: "sh": executable file not found in $PATH
exit 127
Shell da
exit 0
```

**Das bedeutet:** Erst die Gegenprobe macht aus dem Fehlschlag einen Beleg: Derselbe Befehl findet
die Shell, wo es eine gibt.

### Schritt 7: Wie findet der Dienst seine Datenbank, und wie bekommt er das Passwort?

**Ins Terminal:** ein eigenes Netzwerk und darin Redis. `$(…)` setzt die Ausgabe eines Befehls ein;
`exec` macht Redis statt der Shell zu Prozess 1.

```bash
docker network create uebung-netz
docker run -d --name zaehler-redis --network uebung-netz -v "$PWD/geheim:/geheim:ro" \
  redis:8.10.2-alpine sh -c 'exec redis-server --requirepass "$(cat /geheim/redis-passwort.txt)"'
```

Zuerst der rote Fall: der Zähler **ohne** `--network`.

```bash
docker run -d --name zaehler -p 127.0.0.1:18473:8000 -v "$PWD/geheim:/geheim:ro" \
  -e REDIS_HOST=zaehler-redis -e REDIS_PASSWORD_FILE=/geheim/redis-passwort.txt zaehler:schlank
curl -i http://127.0.0.1:18473/bereit
docker rm -f zaehler
```

| Teil | Bedeutung |
|---|---|
| `-p 127.0.0.1:18473:8000` | Port 18473 nur auf deinem Rechner, weitergeleitet an 8000 im Container |
| `-v "$PWD/geheim:/geheim:ro"` | Ordner in den Container einhängen, nur lesbar; `$PWD` ist der aktuelle Pfad |
| `-e NAME=wert` | Umgebungsvariable setzen |
| `curl -i` | Statuszeile und Kopfzeilen mit anzeigen |

→

```text
HTTP/1.0 503 Service Unavailable
{"bereit": false, "grund": "Error -2 connecting to zaehler-redis:6379. Name or service not known."}
```

Nun derselbe Start **mit** Netzwerk:

```bash
docker run -d --name zaehler --network uebung-netz -p 127.0.0.1:18473:8000 -v "$PWD/geheim:/geheim:ro" \
  -e REDIS_HOST=zaehler-redis -e REDIS_PASSWORD_FILE=/geheim/redis-passwort.txt zaehler:schlank
curl -i http://127.0.0.1:18473/bereit
curl http://127.0.0.1:18473/besuch
docker exec zaehler python3 -c 'import os; print(sorted(os.environ))'
```

→

```text
HTTP/1.0 200 OK
{"bereit": true}
{"besuche": 1}
['HOME', 'HOSTNAME', 'LANG', 'PATH', 'PYTHONPATH', 'REDIS_HOST', 'REDIS_PASSWORD_FILE', 'SSL_CERT_FILE']
```

Meldet `curl` einen Verbindungsfehler, startet der Dienst noch: `docker logs zaehler`.

**Das bedeutet:** Nur in einem selbst angelegten Netzwerk löst Docker Containernamen auf, ähnlich wie
Kubernetes den Namen eines Service. `localhost` meint im Container immer den Container selbst. In der
Umgebung steht nur der **Pfad** zum Passwort. Stünde es selbst dort, zeigte es jedes
`docker inspect`. Dasselbe Muster ist in Kubernetes ein Secret, das als Volume eingehängt wird.

Auf einem Linux-Server gelten für die eingehängte Datei die echten Dateirechte: Benutzer 65532 muss
sie lesen dürfen. Docker Desktop auf dem Mac verdeckt dieses Problem oft (hier nicht vorgeführt).

### Schritt 8: Was hätte ein Prüfer sofort gesehen?

**Ins Terminal:**

```bash
hadolint Dockerfile.naiv; echo "exit $?"
hadolint Dockerfile; echo "exit $?"
```

→

```text
Dockerfile.naiv:4 DL3042 warning: Avoid use of cache directory with pip. …
Dockerfile.naiv:5 DL3025 warning: Use arguments JSON notation for CMD and ENTRYPOINT arguments
exit 1
exit 0
```

**Das bedeutet:** hadolint findet die Shell-Form, aber weder root noch das Passwort im Kontext. Kein
Befund heißt „sauber geschrieben", nicht „sicher". Den Rest musst du am Image selbst belegen.

## 5. B — Nachmachen

Weiter in `~/uebung/zaehler`. Schau erst danach in `loesung.md`.

1. **Prüfen auf Knopfdruck** (6 Minuten). Schreibe ein `Makefile` mit zwei Targets: `image` baut
   `zaehler:schlank`, `image-pruefen` endet nur dann mit 0, wenn hadolint nichts meldet, der Prozess
   nicht root ist und keine Shell im Image steckt. Beweise, dass die Prüfung bei `zaehler:naiv` rot
   wird.
   *Hinweis:* Ein `!` mit Leerzeichen vor einem Befehl kehrt seinen Exit-Code um. Überlege, was
   deine Shell-Prüfung meldet, wenn es das Image gar nicht gibt.
2. **Was ist wirklich im Kontext?** (5 Minuten). Lege mit
   `mkdir -p werkzeug/.venv; echo alt > werkzeug/.venv/alt.txt` einen zweiten `.venv`-Ordner an.
   Zeige, dass er trotz `.dockerignore` in den Kontext gelangt, und schließe ihn aus.
   *Hinweis:* Ein Wegwerf-Dockerfile mit `COPY . /kontext` und `RUN find /kontext -type f` macht den
   Kontext sichtbar. In der Doku zu `.dockerignore` steht, was `**` bedeutet.
3. **Ohne distroless** (4 Minuten). Baue als `Dockerfile.slim` eine Variante, deren letzte Stufe
   `python:3.13.11-slim-trixie` ist und die unter der ID 10001 läuft. Vergleiche Größe, Benutzer und
   Shell mit `zaehler:schlank`. Schreibe in zwei Sätzen auf, wann du diese Variante nehmen würdest.
   *Hinweis:* `useradd --help`, Schalter für die ID. Der Benutzer muss vor `USER` angelegt sein.

### Aufräumen

Das entfernt nur Objekte dieser Übung. Fehlt eines, meldet Docker es und macht weiter.

```bash
docker rm -f zaehler zaehler-redis
docker network rm uebung-netz
docker image rm zaehler:naiv zaehler:einstufig zaehler:schlank zaehler:slim zaehler:kontext
```

Die Basis-Images bleiben für das nächste Mal liegen. Vom wiederholten Bauen können namenlose Images
übrig sein (`docker images --filter dangling=true`). Lösche sie nur einzeln, wenn du sicher bist,
dass sie von hier stammen: Die Liste zeigt auch die anderer Projekte.

## 6. C — Transfer

Beantworte diese Fragen für dich, bevor du mit dem Ticket beginnst:

1. Python führt die Quelldatei direkt aus, TypeScript wird übersetzt. Was entsteht im Projekt in der
   ersten Stufe, was davon braucht der Dienst zur Laufzeit, und wo steht das in seiner README?
2. Welche Dateien im Projekt entsprechen `requirements.txt` und `requirements-dev.txt`, und wovon
   darf die Installation deshalb höchstens abhängen?
3. Welche Ordner und Dateien im Projekt entsprechen `.venv/` und `geheim/`, und wie belegst du, dass
   sie nicht im Kontext sind?
4. Was genau muss bei diesem Dienst in der Datei stehen, die das Geheimnis enthält, und welcher
   Rechnername gehört dort hinein? Woher bekommt PostgreSQL sein eigenes Passwort?
5. Wie sieht für „keine Shell", „nicht root" und „sauber gestoppt" jeweils der rote Fall aus, mit dem
   du zeigst, dass deine Prüfung etwas prüft?

Bei der Umsetzung begleitet dich der Coach: `/begleiten 3`.

## Zum Weiterlesen

- Docker: [Build cache](https://docs.docker.com/build/cache/) und
  [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)
- Docker: [Build context](https://docs.docker.com/build/concepts/context/), Abschnitt
  „.dockerignore files"
- Docker: [Dockerfile reference](https://docs.docker.com/reference/dockerfile/#shell-and-exec-form),
  Abschnitt „Shell and exec form"
- Docker: [docker container stop](https://docs.docker.com/reference/cli/docker/container/stop/)
- Docker: [Networking](https://docs.docker.com/engine/network/#user-defined-networks), Abschnitte
  „User-defined networks" und „DNS services"
- [distroless](https://github.com/GoogleContainerTools/distroless): verfügbare Images und Tags
- [hadolint](https://github.com/hadolint/hadolint): Regeln und Konfiguration
