"""Entry point for the Premium Property Real Estate (REPMS) Python web server."""

from __future__ import annotations

import argparse
import os
import socket
import sys
import threading
import webbrowser
from http.server import ThreadingHTTPServer

from repms.db import Database
from repms.handlers import RepmsRequestHandler


class RepmsHTTPServer(ThreadingHTTPServer):
    """Threaded HTTP server configured for clean port binding on Windows and POSIX."""

    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def server_bind(self) -> None:
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def create_server(host: str = "127.0.0.1", port: int = 8000, db: Database | None = None) -> ThreadingHTTPServer:
    """Create and configure the threaded REPMS HTTP server."""
    database = db or Database()

    class BoundHandler(RepmsRequestHandler):
        pass

    BoundHandler.db = database
    return RepmsHTTPServer((host, port), BoundHandler)


def _bind_server(host: str, preferred_port: int, allow_fallback: bool) -> ThreadingHTTPServer:
    try:
        return create_server(host=host, port=preferred_port)
    except OSError as exc:
        if not allow_fallback:
            raise exc
        for candidate in range(preferred_port + 1, preferred_port + 20):
            try:
                return create_server(host=host, port=candidate)
            except OSError:
                continue
        raise exc


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the REPMS Python web application.")
    parser.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"), help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=None, help="Bind port (default: 8000)")
    parser.add_argument("--no-browser", action="store_true", help="Do not automatically open the browser")
    args = parser.parse_args()

    env_port = os.environ.get("PORT")
    preferred_port = args.port if args.port is not None else (int(env_port) if env_port else 8000)
    allow_fallback = args.port is None and not env_port

    try:
        server = _bind_server(args.host, preferred_port, allow_fallback=allow_fallback)
    except OSError as exc:
        print(f"Could not start server on {args.host}:{preferred_port} - {exc}", file=sys.stderr)
        sys.exit(1)

    actual_host, actual_port = server.server_address
    url = f"http://{actual_host}:{actual_port}"
    print(f"Premium Property Real Estate (REPMS) running at {url}")
    print("Press Ctrl+C to stop.")

    if not args.no_browser:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
