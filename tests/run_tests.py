#!/usr/bin/env python3
import http.server
import json
import os
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    done = threading.Event()
    report = {}

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def do_POST(self):
            if self.path != "/__test_report":
                self.send_error(404)
                return
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            report["data"] = json.loads(raw.decode("utf-8"))
            self.send_response(200)
            self.end_headers()
            done.set()

        def log_message(self, format, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    env = os.environ.copy()
    env.update({
        "HOME": "/tmp",
        "XDG_CONFIG_HOME": "/tmp",
        "XDG_CACHE_HOME": "/tmp",
    })

    cmd = [
        "chromium",
        "--headless",
        "--no-sandbox",
        "--disable-gpu",
        "--user-data-dir=/tmp/quina-test-profile",
        f"http://127.0.0.1:{port}/tests/runner.html",
    ]

    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
    )

    try:
        finished = done.wait(timeout=30)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        server.shutdown()

    if not finished or "data" not in report:
        stderr = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
        print("ERROR: Les proves en navegador no han finalitzat dins del temps límit.", file=sys.stderr)
        if stderr:
            print(stderr[-1000:], file=sys.stderr)
        return 1

    data = report["data"]
    for item in data["results"]:
        prefix = "PASS" if item["ok"] else "FAIL"
        print(f"[{prefix}] {item['name']}")
        if not item["ok"]:
            print(f"       {item.get('error', '')}")

    print(f"\nTotal: {data['passed']}/{data['total']} passades, {data['failed']} fallades.")
    return 0 if data["failed"] == 0 and data["total"] > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
