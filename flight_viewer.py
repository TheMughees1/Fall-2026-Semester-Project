"""Run the built browser edition with a Python flight service.

No third-party Python dependencies are required. Normal mode is loopback-only.
--phone explicitly serves a flights-only interface on one RFC1918 interface.
"""

import argparse
import getpass
import ipaddress
import json
import os
from pathlib import Path
import secrets
import socket
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from modules.flight_tracker import Traffic
from modules.common import InputError

ROOT = Path(__file__).resolve().parent
LAN = [
    ipaddress.ip_network(s) for s in ("192.168.0.0/16", "172.16.0.0/12", "10.0.0.0/8")
]


def private(ip):
    addr = ipaddress.ip_address(ip)
    return any(addr in r for r in LAN)


def local_ip():
    ips = []
    try:
        # UDP connect chooses the outbound interface without transmitting any packet.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 80))
            ips.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        ips.extend(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    for ip in ips:
        if private(ip):
            return ip
    raise SystemExit(
        "No private Wi-Fi address found. Connect to your trusted network or use desktop mode."
    )


class ViewerHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, value):
        is_html = isinstance(value, bytes)
        payload = (
            value
            if is_html
            else json.dumps(value, ensure_ascii=False, allow_nan=False).encode()
        )
        self.send_response(status)
        self.send_header(
            "Content-Type",
            "text/html; charset=utf-8"
            if is_html
            else "application/json; charset=utf-8",
        )
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Permissions-Policy",
            "camera=(), microphone=()"
            if self.server.phone
            else "camera=(self), microphone=()",
        )
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; worker-src blob:; connect-src 'self' blob: https://api.adsbdb.com; img-src 'self' data: blob:; media-src blob:; font-src data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        )
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (ConnectionError, OSError):
            pass

    def permitted(self):
        return self.headers.get("Host") == self.server.host and (
            not self.server.phone
            or private(self.client_address[0])
            or self.client_address[0] == "127.0.0.1"
        )

    def do_GET(self):
        if not self.permitted() or urlsplit(self.path).path != self.server.path:
            return self.reply(
                404, {"error": "Use the current link displayed by the launcher."}
            )
        self.reply(200, self.server.page)

    def do_POST(self):
        if (
            not self.permitted()
            or self.path != "/api/traffic"
            or self.headers.get("Origin") != "http://" + self.server.host
            or not secrets.compare_digest(
                self.headers.get("X-Sightline", "").encode(), self.server.token.encode()
            )
        ):
            return self.reply(403, {"error": "Use the current local session."})
        if not self.server.slots.acquire(blocking=False):
            return self.reply(429, {"error": "Wait for the last request to finish."})
        try:
            self.connection.settimeout(12)
            n = int(self.headers.get("Content-Length", "0"))
            if not 1 <= n <= 2048:
                return self.reply(413, {"error": "Invalid traffic query."})
            body = json.loads(self.rfile.read(n))
            out = self.server.traffic.fetch(body)
            self.reply(200, out)
        except InputError as e:
            self.reply(400, {"error": str(e)})
        except (ValueError, OSError, TypeError):
            self.reply(400, {"error": "Cannot process this flight query."})
        except Exception:
            self.reply(
                503, {"error": "The flight service did not respond. Try again later."}
            )
        finally:
            self.server.slots.release()


class Viewer(ThreadingHTTPServer):
    def __init__(self, phone=False, ip=None):
        self.phone = phone
        self.traffic = Traffic(public_only=phone)
        self.slots = threading.BoundedSemaphore(3)
        self.token = secrets.token_hex(24)
        self.path = "/" + secrets.token_urlsafe(16) + "/" if phone else "/"
        path = (
            ROOT / "assets/flight.template" if phone else ROOT / "Sightline-Atlas.html"
        )
        page = path.read_bytes()
        if page.count(b"__FLIGHT_TOKEN__") != 1 or not page.strip().endswith(
            b"</html>"
        ):
            raise SystemExit(
                "Page incomplete. Extract the full ZIP again and verify its checksums."
            )
        self.page = page.replace(b"__FLIGHT_TOKEN__", self.token.encode())
        bind = (ip or local_ip()) if phone else "127.0.0.1"
        if not private(bind) and bind != "127.0.0.1":
            raise ValueError("Only private network addresses may be used.")
        super().__init__((bind, 0), ViewerHandler)
        self.host = f"{bind}:{self.server_address[1]}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--phone", action="store_true")
    parser.add_argument("--airlabs", action="store_true")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    if args.phone:
        print("Private Wi-Fi mode. Only open the QR link on your own trusted network.")
        print(
            "Anyone on the network with this temporary HTTP link can use the public flight service."
        )
    elif args.airlabs:
        key = getpass.getpass(
            "Personal AirLabs API key for this session (Enter to skip): "
        ).strip()
        if key:
            os.environ["AIRLABS_API_KEY"] = key
    with Viewer(args.phone) as server:
        url = "http://" + server.host + server.path + ("" if args.phone else "#flights")
        print("Sightline Atlas is ready at", url, flush=True)
        if args.phone:
            print("Open this link on your phone or select Pair phone on the computer.")
        print("Keep this window open. Press Ctrl+C to stop.")
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
