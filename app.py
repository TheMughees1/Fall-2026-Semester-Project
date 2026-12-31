"""Run the Sightline Python workspace on loopback. No uploads are saved by the server."""

import json
import os
import secrets
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent

# Local credentials stay outside the portable distribution.
try:
    _credentials = json.loads((ROOT / "local_credentials.json").read_text(encoding="utf8"))
except FileNotFoundError:
    _credentials = {}
except (OSError, ValueError):
    raise SystemExit("Cannot read local_credentials.json. Run SETUP_AI_KEYS.bat.")
for _name in ("GEMINI_API_KEY", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"):
    if isinstance(_credentials.get(_name), str) and _credentials[_name].strip():
        os.environ.setdefault(_name, _credentials[_name].strip())
del _credentials
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
os.environ.setdefault("GLOG_minloglevel", "2")
if sys.platform == "win32":
    _dlls = [
        os.add_dll_directory(str(d))
        for d in [
            Path(sys.executable).parent / "Lib/site-packages/mediapipe/tasks/c",
            Path(sys.executable).parent / "Lib/site-packages/pymupdf",
        ]
        if d.is_dir()
    ]
from modules.api import Studio
from modules.flight_tracker import Traffic
from modules.common import InputError


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def response(self, status, data):
        mime = (
            "text/html; charset=utf-8"
            if isinstance(data, bytes)
            else "application/json; charset=utf-8"
        )
        raw = (
            data
            if isinstance(data, bytes)
            else json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
        )
        self.send_response(status)
        for key, val in {
            "Content-Type": mime,
            "Content-Length": str(len(raw)),
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Permissions-Policy": "camera=(self), microphone=()",
            "Content-Security-Policy": "default-src 'none'; connect-src 'self' blob: https://api.adsbdb.com; img-src 'self' blob: data:; media-src blob:; font-src data: blob:; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; frame-ancestors 'none'; base-uri 'none' ",
        }.items():
            self.send_header(key, val)
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (ConnectionResetError, BrokenPipeError):
            pass

    def do_GET(self):
        if (
            self.headers.get("Host") != self.server.host
            or urlsplit(self.path).path != "/"
        ):
            return self.response(404, {})
        self.response(200, self.server.page)

    def do_POST(self):
        if (
            self.headers.get("Host") != self.server.host
            or self.headers.get("Origin") != "http://" + self.server.host
            or not secrets.compare_digest(
                self.headers.get("X-Sightline", ""), self.server.token
            )
        ):
            return self.response(
                403, {"error": "Reload Sightline to start a new session."}
            )
        if not self.server.slots.acquire(blocking=False):
            return self.response(
                429, {"error": "Wait for the previous operation to finish."}
            )
        try:
            url = urlsplit(self.path)
            n = int(self.headers.get("Content-Length", "0"))
            if n <= 0 or n > 46000000:
                return self.response(
                    413, {"error": "Use files totalling 32 MB or less."}
                )
            self.connection.settimeout(30)
            body = self.rfile.read(n)
            if url.path == "/api/frame":
                args = parse_qs(url.query)
                val = self.server.service.frame(
                    body, args.get("mode", [""])[0], args.get("cut", [".48"])[0], args.get("mirror", ["0"])[0] == "1"
                )
            elif url.path == "/api/traffic":
                val = self.server.traffic.fetch(json.loads(body))
            elif url.path in (
                "/api/pdf",
                "/api/chat",
                "/api/image",
                "/api/study",
                "/api/quiz",
                "/api/map",
                "/api/solve",
                "/api/notes",
                "/api/lab-report",
            ):
                val = self.server.service.run(url.path[5:], json.loads(body))
            else:
                return self.response(404, {})
            self.response(200, val)
        except InputError as err:
            self.response(400, {"error": str(err)})
        except ImportError:
            self.response(
                503,
                {
                    "error": "An installed library is missing. Run the setup check and extract the full package."
                },
            )
        except Exception as err:
            print("Request failed:", type(err).__name__, file=sys.stderr)
            self.response(
                400,
                {
                    "error": "Unable to process this input. Check the file, password, page range and selected format."
                },
            )
        finally:
            self.server.slots.release()


class LocalServer(ThreadingHTTPServer):
    def __init__(self):
        self.service = Studio()
        self.traffic = Traffic()
        self.token = secrets.token_hex(24)
        self.slots = threading.BoundedSemaphore(3)
        self.page = (
            (ROOT / "assets" / "workspace.template")
            .read_bytes()
            .replace(b"__LOCAL_TOKEN__", self.token.encode())
        )
        super().__init__(("127.0.0.1", 0), Handler)
        self.host = "127.0.0.1:" + str(self.server_address[1])

    def server_close(self):
        super().server_close()
        self.service.close()


def main():
    if "--ai" in sys.argv:
        import getpass

        key = getpass.getpass(
            "OpenAI API key for this session only (Enter to skip): "
        ).strip()
        if key:
            os.environ["OPENAI_API_KEY"] = key
    if "--airlabs" in sys.argv:
        import getpass

        key = getpass.getpass(
            "AirLabs API key for this session (Enter to skip): "
        ).strip()
        if key:
            os.environ["AIRLABS_API_KEY"] = key
    with LocalServer() as server:
        link = "http://" + server.host + "/"
        if "--flights" in sys.argv or "--airlabs" in sys.argv:
            link += "#flights"
        elif "--documents" in sys.argv:
            link += "#pdf"
        elif "--labs" in sys.argv:
            link += "#labs"
        elif "--cosmos" in sys.argv:
            link += "#cosmos"
        elif "--ai" in sys.argv or "--local-chat" in sys.argv or "--gemini-chat" in sys.argv:
            link += "#chat"
        print("Sightline is ready. Open", link, flush=True)
        print("Keep this window open. Press Ctrl+C to exit.")
        if "--no-browser" not in sys.argv:
            try:
                if not webbrowser.open(link):
                    print("Open the address above in Chrome or Edge.")
            except (OSError, webbrowser.Error):
                print("Open the address above in Chrome or Edge.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
