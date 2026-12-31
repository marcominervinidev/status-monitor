# Lösungen zu Teil B

Alle Lösungen gelten für den Besucherzähler im Übungsordner. Die Ausgaben sind echt und gekürzt.
hadolint lief beim Trainer im Container-Image `hadolint/hadolint:v2.15.1` statt als lokales Programm.

## 1. Prüfen auf Knopfdruck

**In die Datei `Makefile`** (vor jeder Rezeptzeile ein Tabulator):

```make
IMAGE ?= zaehler:schlank
HADOLINT ?= hadolint

.PHONY: help image image-pruefen

help: ## Zeigt diese Liste
	@grep '^[a-z].*## ' Makefile | sed 's/:.*##/ -/'

image: ## Baut das Image
	docker build -t $(IMAGE) .

image-pruefen: ## Prüft Dockerfile und Image
	$(HADOLINT) Dockerfile
	docker run --rm --entrypoint python3 $(IMAGE) -c 'import os, redis; assert os.getuid() != 0'
	! docker run --rm --entrypoint sh $(IMAGE) -c true
```

**Ins Terminal**, erst der grüne, dann der rote Fall:

```bash
make image
make image-pruefen; echo "exit $?"
make image-pruefen IMAGE=zaehler:naiv; echo "exit $?"
```

```text
… exec: "sh": executable file not found in $PATH
exit 0
...
AssertionError
make: *** [image-pruefen] Error 1
exit 2
```

Im grünen Fall steht eine Fehlermeldung von Docker in der Ausgabe, und das ist richtig so: Der
Start der Shell *soll* scheitern, `!` macht daraus eine 0. `assert` beendet Python mit 1, wenn die
Bedingung nicht stimmt.

Die Falle steckt in der letzten Zeile. Prüfe sie allein mit einem Image, das es nicht gibt:

```bash
! docker run --rm --entrypoint sh zaehler:gibtsnicht -c true; echo "exit $?"
```

```text
Unable to find image 'zaehler:gibtsnicht' locally
exit 0
```

Grün, obwohl nichts geprüft wurde. `!` unterscheidet nicht, *warum* etwas scheitert. Deshalb steht
davor eine Zeile, die nur gelingen kann, wenn das Image da ist und startet. Mit ihr endet
`make image-pruefen IMAGE=zaehler:gibtsnicht` mit 2.

`image-pruefen` hängt hier absichtlich nicht von `image` ab. Sonst würde
`make image-pruefen IMAGE=zaehler:naiv` zuerst das gute Dockerfile unter dem Namen `zaehler:naiv`
bauen, und der rote Fall wäre verschwunden.

## 2. Was ist wirklich im Kontext?

**In die Datei `Dockerfile.kontext`:**

```dockerfile
FROM python:3.13.11-slim-trixie
COPY . /kontext
RUN find /kontext -type f
```

**Ins Terminal:**

```bash
mkdir -p werkzeug/.venv; echo alt > werkzeug/.venv/alt.txt
docker build --no-cache --progress=plain -f Dockerfile.kontext -t zaehler:kontext . 2>&1 | grep ' /kontext/'
```

```text
#7 1.370 /kontext/test_zaehler.py
#7 1.370 /kontext/Dockerfile
#7 1.370 /kontext/werkzeug/.venv/alt.txt
...
```

`find … -type f` listet alle Dateien, `--no-cache` erzwingt, dass die Zeile wirklich läuft und etwas
ausgibt. Das Muster `.venv/` gilt in `.dockerignore` nur für die oberste Ebene. In `.gitignore`
träfe dasselbe Muster überall, daher kommt die Verwechslung. `**` steht für beliebig viele Ordner,
auch keinen.

**In die Datei `.dockerignore`:**

```text
**/.git/
**/.venv/
**/geheim/
```

Derselbe Befehl zeigt danach weder `werkzeug/.venv/alt.txt` noch etwas aus `.git`, `.venv` oder
`geheim`.

Dass eine Datei im fertigen Image fehlt, beweist noch nicht, dass sie im Kontext fehlt. Ein
Dockerfile, das nur einzelne Dateien kopiert, sieht auch ohne `.dockerignore` sauber aus, bis jemand
`COPY . .` hineinschreibt. Darum der Umweg über das Wegwerf-Dockerfile.

## 3. Ohne distroless

**In die Datei `Dockerfile.slim`:**

```dockerfile
FROM python:3.13.11-slim-trixie AS bauen
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir --target /pakete -r requirements.txt

FROM python:3.13.11-slim-trixie
RUN useradd --uid 10001 --no-create-home zaehler
WORKDIR /app
COPY --from=bauen /pakete /pakete
COPY zaehler.py ./
ENV PYTHONPATH=/pakete
USER 10001
CMD ["python", "zaehler.py"]
```

**Ins Terminal:**

```bash
docker build -f Dockerfile.slim -t zaehler:slim .
docker images zaehler
docker run --rm zaehler:slim id
docker run --rm zaehler:slim sh -c 'echo Shell da; pip --version; touch /app/neu'; echo "exit $?"
hadolint Dockerfile.slim; echo "exit $?"
```

```text
zaehler:schlank     79.6MB
zaehler:slim        150MB
uid=10001(zaehler) gid=10001(zaehler) groups=10001(zaehler)
Shell da
pip 25.3 from /usr/local/lib/python3.13/site-packages/pip (python 3.13)
touch: cannot touch '/app/neu': Permission denied
exit 1
exit 0
```

`useradd` braucht root und steht deshalb vor `USER`. Die Dateien aus `COPY` gehören root, der Dienst
darf sie lesen, aber nicht verändern. Das ist erwünscht: Wer in den Dienst einbricht, kann den Code
nicht austauschen. `CMD` nennt hier `python`, weil dieses Basis-Image keinen Entrypoint mitbringt.

Eine mögliche Begründung in zwei Sätzen: „Wir nehmen slim, wenn der Dienst zur Laufzeit ein
Systemprogramm braucht oder es kein passendes distroless-Image für unsere Version gibt. Dafür nehmen
wir in Kauf, dass Shell und Paketmanager im Image bleiben und das Image fast doppelt so groß ist."
