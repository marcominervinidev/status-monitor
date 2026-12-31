"""Visitor counter: counts visits in Redis. Practice example, not part of the product."""

import json
import os
import signal
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import redis

PORT = int(os.environ.get("PORT", "8000"))
REDIS_HOST = os.environ.get("REDIS_HOST", "localhost")
PASSWORD_FILE = os.environ.get("REDIS_PASSWORD_FILE")


def read_password(path):
    return Path(path).read_text().strip() if path else None


store = redis.Redis(
    host=REDIS_HOST,
    password=read_password(PASSWORD_FILE),
    socket_connect_timeout=2,
    socket_timeout=2,
)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            if self.path == "/besuch":
                self.answer(200, {"besuche": store.incr("besuche")})
            elif self.path == "/bereit":
                store.ping()
                self.answer(200, {"bereit": True})
            else:
                self.answer(404, {"fehler": "unbekannter Pfad"})
        except redis.RedisError as error:
            self.answer(503, {"bereit": False, "grund": str(error)})

    def answer(self, status, body):
        data = (json.dumps(body, ensure_ascii=False) + "\n").encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main():
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)

    def stop(signum, frame):
        print("SIGTERM received", flush=True)
        threading.Thread(target=server.shutdown).start()

    signal.signal(signal.SIGTERM, stop)
    print(f"listening on {PORT}, pid {os.getpid()}, uid {os.getuid()}", flush=True)
    server.serve_forever()
    print("stopped", flush=True)


if __name__ == "__main__":
    main()
