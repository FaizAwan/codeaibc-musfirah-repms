"""HTTP request handler for the REPMS Python web server."""

from __future__ import annotations

import json
import mimetypes
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from .db import BUSINESS_TABLES, Database

ROOT_DIR = Path(__file__).resolve().parent.parent
STATIC_OVERRIDE_DIR = Path(__file__).resolve().parent / "static"

SESSION_COOKIE = "repms_session"
MAX_JSON_BYTES = 4 * 1024 * 1024  # 4 MB (allows 1.2 MB base64 image uploads)

ROLE_HOME = {
    "agent": "agent.html",
    "owner": "owner.html",
    "buyer": "buyer.html",
}

TABLE_PREFIXES = {
    "properties": "prop",
    "photos": "ph",
    "owners": "own",
    "inquiries": "inq",
    "visits": "vis",
    "consultations": "con",
}

PUBLIC_PAGES = {
    "/properties": "properties.html",
    "/properties.html": "properties.html",
    "/property": "property.html",
    "/property.html": "property.html",
    "/report": "report.html",
    "/reports": "report.html",
    "/report.html": "report.html",
    "/reports.html": "report.html",
    "/contact": "contact.html",
    "/contact.html": "contact.html",
    "/agents": "contact.html",
    "/advisors": "contact.html",
}

PORTAL_ALIASES = {
    "/agent": "agent",
    "/agent.html": "agent",
    "/owner": "owner",
    "/owner.html": "owner",
    "/buyer": "buyer",
    "/buyer.html": "buyer",
}

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
}


def _guess_mime(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in MIME_OVERRIDES:
        return MIME_OVERRIDES[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"


def _safe_resolve(base_dir: Path, relative_parts: str) -> Path | None:
    """Resolve relative_parts inside base_dir, rejecting path traversal."""
    clean_rel = relative_parts.lstrip("/\\")
    if not clean_rel:
        return None
    try:
        base_resolved = base_dir.resolve()
        candidate = (base_resolved / clean_rel).resolve()
        candidate.relative_to(base_resolved)
    except (ValueError, OSError):
        return None
    if not candidate.is_file():
        return None
    return candidate


class RepmsRequestHandler(BaseHTTPRequestHandler):
    """Serves pages, static assets, and JSON APIs backed by SQLite."""

    server_version = "REPMServer/1.0"
    db: Database

    def log_message(self, format: str, *args: Any) -> None:
        # Clean concise request logging
        print(f"[{self.log_date_time_string()}] {self.address_string()} - {format % args}")

    # ---------- Cookie & Session Helpers ----------

    def _get_session_token(self) -> str | None:
        raw_cookie = self.headers.get("Cookie")
        if not raw_cookie:
            return None
        cookie = SimpleCookie()
        try:
            cookie.load(raw_cookie)
        except Exception:
            return None
        morsel = cookie.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def _current_session(self) -> dict[str, Any] | None:
        return self.db.get_session(self._get_session_token())

    def _session_cookie_header(self, token: str, clear: bool = False) -> str:
        if clear:
            return f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
        return f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax"

    # ---------- Response Helpers ----------

    def _send_json(
        self,
        status: int,
        payload: dict[str, Any],
        extra_headers: dict[str, str] | None = None,
    ) -> None:
        body = json.dumps(payload).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _send_redirect(self, location: str) -> None:
        try:
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", location)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _send_file(self, file_path: Path, cache: bool = True) -> None:
        data = file_path.read_bytes()
        mime = _guess_mime(file_path)
        try:
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            if not cache or file_path.suffix.lower() in (".html", ".js"):
                self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _read_json_body(self) -> dict[str, Any] | None:
        length_raw = self.headers.get("Content-Length", "0")
        try:
            length = int(length_raw)
        except ValueError:
            return None
        if length < 0 or length > MAX_JSON_BYTES:
            return None
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            return None
        return parsed if isinstance(parsed, dict) else None

    # ---------- HTTP Method Dispatch ----------

    def _send_not_found_page(self, requested_path: str) -> None:
        html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Page Not Found | Premium Property Real Estate</title>
  <link rel="stylesheet" href="/css/styles.css" />
</head>
<body>
  <main class="auth-wrapper">
    <div class="auth-card" style="text-align:center;">
      <span class="hero-badge" style="color:var(--navy-900);border-color:var(--gold-500);">404 &middot; Route Not Found</span>
      <h1 style="font-family:var(--font-editorial);margin:12px 0 8px;">Page Not Found</h1>
      <p style="color:var(--text-muted);margin-bottom:20px;">
        No page matched <code>{requested_path}</code>. Choose one of the active pages below:
      </p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
        <a href="/index.html" class="btn btn-primary">Home Portfolio</a>
        <a href="/properties.html" class="btn btn-outline">Property Directory</a>
        <a href="/report.html" class="btn btn-outline">Reports</a>
        <a href="/contact.html" class="btn btn-outline">Contact</a>
      </div>
    </div>
  </main>
</body>
</html>"""
        body = html.encode("utf-8")
        try:
            self.send_response(HTTPStatus.NOT_FOUND)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        raw_path = unquote(parsed.path)
        path = raw_path.rstrip("/") or "/"

        # API GET routes
        if path == "/api/bootstrap":
            session = self._current_session()
            self._send_json(HTTPStatus.OK, self.db.get_bootstrap_data(session))
            return

        if path == "/api/auth/session":
            session = self._current_session()
            self._send_json(HTTPStatus.OK, {"ok": True, "session": session})
            return

        if path == "/api/properties":
            qs = parse_qs(parsed.query)
            filters = {k: vals[0] for k, vals in qs.items() if vals}
            self._send_json(HTTPStatus.OK, self.db.get_filtered_properties(filters))
            return

        if path.startswith("/api/properties/"):
            prop_id = path[len("/api/properties/"):].strip("/")
            detail = self.db.get_property_detail(prop_id)
            if not detail:
                self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Property not found."})
                return
            self._send_json(HTTPStatus.OK, {"ok": True, **detail})
            return

        if path == "/api/report":
            session = self._current_session()
            self._send_json(HTTPStatus.OK, {"ok": True, **self.db.get_report_data(session)})
            return

        if path == "/api/directory":
            self._send_json(HTTPStatus.OK, {"ok": True, **self.db.get_public_directory_summary()})
            return

        # HTML page routes (with extensionless aliases and server-side role isolation)
        if path in ("/", "/home", "/index", "/index.html"):
            self._send_file(ROOT_DIR / "index.html", cache=False)
            return

        if path.startswith("/property/"):
            prop_id = path[len("/property/"):].strip("/")
            if prop_id:
                self._send_redirect(f"/property.html?id={prop_id}")
                return

        if path in PUBLIC_PAGES:
            self._send_file(ROOT_DIR / PUBLIC_PAGES[path], cache=False)
            return

        if path in ("/login", "/login.html"):
            session = self._current_session()
            if session and session.get("role") in ROLE_HOME:
                self._send_redirect(ROLE_HOME[session["role"]])
                return
            self._send_file(ROOT_DIR / "login.html", cache=False)
            return

        if path in PORTAL_ALIASES:
            required_role = PORTAL_ALIASES[path]
            session = self._current_session()
            if not session:
                self._send_redirect(f"login.html?role={required_role}")
                return
            if session.get("role") != required_role:
                self._send_redirect(ROLE_HOME.get(session.get("role", ""), "login.html"))
                return
            self._send_file(ROOT_DIR / f"{required_role}.html", cache=False)
            return

        # JS routes (serve Python-API adapters for db.js, auth.js, pages/agent.js)
        if path.startswith("/js/"):
            rel_js = path[len("/js/"):]
            override_file = _safe_resolve(STATIC_OVERRIDE_DIR / "js", rel_js)
            if override_file:
                self._send_file(override_file, cache=False)
                return
            orig_js = _safe_resolve(ROOT_DIR / "js", rel_js)
            if orig_js:
                self._send_file(orig_js, cache=False)
                return

        # CSS & Asset routes
        if path.startswith("/css/"):
            css_file = _safe_resolve(ROOT_DIR / "css", path[len("/css/"):])
            if css_file:
                self._send_file(css_file)
                return

        if path == "/favicon.ico":
            crest = _safe_resolve(ROOT_DIR / "assets", "images/commander-city-mark.svg")
            if crest:
                self._send_file(crest)
                return

        if path.startswith("/assets/"):
            asset_file = _safe_resolve(ROOT_DIR / "assets", path[len("/assets/"):])
            if asset_file:
                self._send_file(asset_file)
                return

        self._send_not_found_page(html_escape(path))

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/auth/login":
            self._handle_login()
            return
        if path == "/api/auth/register":
            self._handle_register()
            return
        if path == "/api/auth/logout":
            self._handle_logout()
            return
        if path == "/api/reset-demo":
            self._handle_reset_demo()
            return
        if path == "/api/inquiries":
            self._handle_public_inquiry()
            return
        if path == "/api/visits":
            self._handle_public_visit()
            return
        if path == "/api/consultations":
            self._handle_create_consultation()
            return
        if path.startswith("/api/rows/"):
            table_name = path[len("/api/rows/"):].strip("/")
            self._handle_insert_row(table_name)
            return

        self._send_not_found_page(html_escape(path))

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path.startswith("/api/rows/"):
            parts = [p for p in path[len("/api/rows/"):].split("/") if p]
            if len(parts) == 2:
                self._handle_update_row(parts[0], parts[1])
                return
        self._send_not_found_page(html_escape(path))

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path.startswith("/api/rows/"):
            parts = [p for p in path[len("/api/rows/"):].split("/") if p]
            if len(parts) == 2:
                self._handle_delete_row(parts[0], parts[1])
                return
        self._send_not_found_page(html_escape(path))

    # ---------- API Handlers ----------

    def _handle_login(self) -> None:
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid request payload."})
            return

        res = self.db.authenticate_user(
            email=str(body.get("email", "")),
            password=str(body.get("password", "")),
            expected_role=body.get("expectedRole") or None,
        )
        if not res["ok"]:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": res["error"]})
            return

        session = res["session"]
        redirect = ROLE_HOME.get(session["role"], "index.html")
        self._send_json(
            HTTPStatus.OK,
            {"ok": True, "session": session, "redirect": redirect},
            extra_headers={"Set-Cookie": self._session_cookie_header(res["token"])},
        )

    def _handle_register(self) -> None:
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid request payload."})
            return

        res = self.db.register_user(
            role=str(body.get("role", "")),
            name=str(body.get("name", "")),
            email=str(body.get("email", "")),
            phone=str(body.get("phone", "")),
            city=str(body.get("city", "Lahore")),
            address=str(body.get("address", "")),
            password=str(body.get("password", "")),
        )
        if not res["ok"]:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": res["error"]})
            return

        session = res["session"]
        redirect = ROLE_HOME.get(session["role"], "index.html")
        self._send_json(
            HTTPStatus.CREATED,
            {"ok": True, "session": session, "redirect": redirect},
            extra_headers={"Set-Cookie": self._session_cookie_header(res["token"])},
        )

    def _handle_logout(self) -> None:
        token = self._get_session_token()
        self.db.delete_session(token)
        self._send_json(
            HTTPStatus.OK,
            {"ok": True},
            extra_headers={"Set-Cookie": self._session_cookie_header("", clear=True)},
        )

    def _require_agent_session(self) -> dict[str, Any] | None:
        session = self._current_session()
        if not session:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": "Authentication required."})
            return None
        if session.get("role") != "agent":
            self._send_json(HTTPStatus.FORBIDDEN, {"ok": False, "error": "Agent role required."})
            return None
        return session

    def _handle_insert_row(self, table_name: str) -> None:
        session = self._require_agent_session()
        if not session:
            return
        if table_name not in BUSINESS_TABLES:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid table name."})
            return
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return

        prefix = TABLE_PREFIXES[table_name]
        row = self.db.insert_row(table_name, prefix, body)
        self._send_json(
            HTTPStatus.CREATED,
            {"ok": True, "row": row, "bootstrap": self.db.get_bootstrap_data(session)},
        )

    def _handle_update_row(self, table_name: str, row_id: str) -> None:
        session = self._require_agent_session()
        if not session:
            return
        if table_name not in BUSINESS_TABLES:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid table name."})
            return
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return

        row = self.db.update_row(table_name, row_id, body)
        if row is None:
            self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Record not found."})
            return
        self._send_json(
            HTTPStatus.OK,
            {"ok": True, "row": row, "bootstrap": self.db.get_bootstrap_data(session)},
        )

    def _handle_delete_row(self, table_name: str, row_id: str) -> None:
        session = self._require_agent_session()
        if not session:
            return
        if table_name not in BUSINESS_TABLES:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid table name."})
            return

        deleted = self.db.delete_row(table_name, row_id)
        self._send_json(
            HTTPStatus.OK,
            {"ok": True, "deleted": deleted, "bootstrap": self.db.get_bootstrap_data(session)},
        )

    def _handle_public_inquiry(self) -> None:
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return
        session = self._current_session()
        res = self.db.create_public_inquiry(body, session)
        if not res["ok"]:
            self._send_json(HTTPStatus.BAD_REQUEST, res)
            return
        self._send_json(HTTPStatus.CREATED, res)

    def _handle_public_visit(self) -> None:
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return
        session = self._current_session()
        res = self.db.create_public_visit(body, session)
        if not res["ok"]:
            self._send_json(HTTPStatus.BAD_REQUEST, res)
            return
        self._send_json(HTTPStatus.CREATED, res)

    def _handle_create_consultation(self) -> None:
        body = self._read_json_body()
        if body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Invalid JSON body."})
            return
        res = self.db.create_consultation(body)
        if not res["ok"]:
            self._send_json(HTTPStatus.BAD_REQUEST, res)
            return
        self._send_json(HTTPStatus.CREATED, res)

    def _handle_reset_demo(self) -> None:
        session = self._require_agent_session()
        if not session:
            return
        self.db.reset_demo_database()
        # Re-establish agent session if a non-demo agent triggered reset
        if not self.db.get_session(self._get_session_token()):
            # Restore demo agent session seamlessly if needed
            token = self.db.create_session("usr_agent1")
            new_session = self.db.get_session(token)
            self._send_json(
                HTTPStatus.OK,
                {"ok": True, "bootstrap": self.db.get_bootstrap_data(new_session)},
                extra_headers={"Set-Cookie": self._session_cookie_header(token)},
            )
            return

        self._send_json(
            HTTPStatus.OK,
            {"ok": True, "bootstrap": self.db.get_bootstrap_data(session)},
        )
