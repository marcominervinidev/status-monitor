"""A tiny dice service with two endpoints: /wuerfel and /healthz."""
import json
import os
import random
from http.server import BaseHTTPRequestHandler, HTTPServer


def roll(sides=6):
    """Return a random number between 1 and sides."""
    if sides < 2:
        raise ValueError("a die needs at least 2 sides")
    return random.randint(1, sides)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/healthz":
            self.reply(200, {"status": "ok"})
        elif self.path == "/wuerfel":
            self.reply(200, {"wurf": roll()})
        else:
            self.reply(404, {"error": "not found"})

    def reply(self, status, body):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write((json.dumps(body) + "\n").encode())


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print(f"listening on http://127.0.0.1:{port}", flush=True)
    try:
        HTTPServer(("127.0.0.1", port), Handler).serve_forever()
    except KeyboardInterrupt:
        print("stopped")
