"""SQLite persistence, seed data, CRUD, and filtering for REPMS."""

from __future__ import annotations

import os
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .security import generate_session_token, hash_password

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "repms.db"

IMG = {
    "villa": "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
    "house": "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80",
    "apartment": "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80",
    "plot": "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
    "commercial": "https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200&q=80",
    "interior": "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80",
}

DEFAULT_CITIES = ("Lahore", "Karachi", "Islamabad", "Rawalpindi", "Multan", "Faisalabad")

BUSINESS_TABLES = ("properties", "photos", "owners", "inquiries", "visits", "consultations")


def today_iso() -> str:
    """Return current UTC date as YYYY-MM-DD."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def make_id(prefix: str) -> str:
    """Generate a unique string ID with the given prefix."""
    ts = int(time.time() * 1000)
    rand = secrets.token_hex(3)
    return f"{prefix}_{ts:x}_{rand}"


def _safe_float(value: Any, default: float = 0.0) -> float:
    """Parse a finite non-negative float, falling back to default on bad input."""
    if value in (None, ""):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if num != num or num in (float("inf"), float("-inf")) or num < 0:
        return default
    return num


def _safe_int(value: Any, default: int = 0) -> int:
    """Parse a non-negative integer, falling back to default on bad input."""
    if value in (None, ""):
        return default
    try:
        num = int(float(value))
    except (TypeError, ValueError):
        return default
    return max(0, num)


class Database:
    """Thread-safe SQLite database wrapper mirroring the REPMS schema."""

    def __init__(self, db_path: Path | str | None = None) -> None:
        env_path = os.environ.get("REPMS_DB_PATH")
        self.db_path = Path(db_path or env_path or DEFAULT_DB_PATH)
        self._lock = threading.RLock()
        self._init_schema()
        self.ensure_initialized()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('agent', 'owner', 'buyer')),
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    phone TEXT NOT NULL DEFAULT '',
                    salt TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    owner_id TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS owners (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    user_id TEXT NOT NULL DEFAULT '',
                    name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    email TEXT NOT NULL DEFAULT '',
                    city TEXT NOT NULL DEFAULT '',
                    address TEXT NOT NULL DEFAULT '',
                    cnic TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS properties (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    city TEXT NOT NULL,
                    address TEXT NOT NULL,
                    price REAL NOT NULL DEFAULT 0,
                    size_sqft REAL NOT NULL DEFAULT 0,
                    size_label TEXT NOT NULL DEFAULT '',
                    type TEXT NOT NULL,
                    status TEXT NOT NULL,
                    bedrooms INTEGER NOT NULL DEFAULT 0,
                    owner_id TEXT NOT NULL DEFAULT '',
                    description TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS photos (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    property_id TEXT NOT NULL,
                    url TEXT NOT NULL,
                    caption TEXT NOT NULL DEFAULT '',
                    is_cover INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS inquiries (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    property_id TEXT NOT NULL,
                    buyer_id TEXT NOT NULL DEFAULT '',
                    buyer_name TEXT NOT NULL,
                    buyer_email TEXT NOT NULL DEFAULT '',
                    buyer_phone TEXT NOT NULL DEFAULT '',
                    message TEXT NOT NULL,
                    reply TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS visits (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    property_id TEXT NOT NULL,
                    buyer_id TEXT NOT NULL DEFAULT '',
                    visitor_name TEXT NOT NULL,
                    visitor_phone TEXT NOT NULL,
                    visit_date TEXT NOT NULL,
                    visit_time TEXT NOT NULL,
                    notes TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS consultations (
                    id TEXT PRIMARY KEY,
                    sort_order INTEGER NOT NULL,
                    full_name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    email TEXT NOT NULL DEFAULT '',
                    city TEXT NOT NULL DEFAULT '',
                    service_type TEXT NOT NULL DEFAULT 'Property Valuation',
                    message TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'New',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )

    def ensure_initialized(self) -> None:
        """Populate demo seed data if the database has no users or properties yet."""
        with self._lock, self._connect() as conn:
            user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            prop_count = conn.execute("SELECT COUNT(*) FROM properties").fetchone()[0]
            if user_count > 0 and prop_count > 0:
                return
            self._seed_tables(conn)

    def reset_demo_database(self) -> None:
        """Reset all business tables and users back to the default demo records."""
        with self._lock, self._connect() as conn:
            for table in ("consultations", "visits", "inquiries", "photos", "properties", "owners", "users"):
                conn.execute(f"DELETE FROM {table}")
            self._seed_tables(conn)

    def _seed_tables(self, conn: sqlite3.Connection) -> None:
        agent_salt, agent_hash = hash_password("Agent@123")
        owner1_salt, owner1_hash = hash_password("Owner@123")
        owner2_salt, owner2_hash = hash_password("Owner@123")
        buyer_salt, buyer_hash = hash_password("Buyer@123")

        owners = [
            ("own_1", 3, "usr_owner1", "Tariq Mahmood", "0300-4112233", "owner@commandercity.pk", "Lahore", "Block K, DHA Phase 5, Lahore", "35202-1122334-1", "2026-11-01"),
            ("own_2", 2, "usr_owner2", "Ayesha Siddiqui", "0321-8899001", "ayesha.owner@commandercity.pk", "Karachi", "Block 4, Clifton, Karachi", "42301-5566778-2", "2026-11-03"),
            ("own_3", 1, "", "Kamran Qureshi", "0333-5544332", "kamran.q@example.com", "Islamabad", "Sector F-10/3, Islamabad", "61101-9988776-3", "2026-11-05"),
        ]
        conn.executemany(
            "INSERT INTO owners (id, sort_order, user_id, name, phone, email, city, address, cnic, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            owners,
        )

        users = [
            ("usr_agent1", 4, "agent", "Bilal Ahmed (Senior Agent)", "agent@commandercity.pk", "0301-7778899", agent_salt, agent_hash, "", "2026-11-01"),
            ("usr_owner1", 3, "owner", "Tariq Mahmood", "owner@commandercity.pk", "0300-4112233", owner1_salt, owner1_hash, "own_1", "2026-11-01"),
            ("usr_owner2", 2, "owner", "Ayesha Siddiqui", "ayesha.owner@commandercity.pk", "0321-8899001", owner2_salt, owner2_hash, "own_2", "2026-11-03"),
            ("usr_buyer1", 1, "buyer", "Sara Khan", "buyer@commandercity.pk", "0345-2233445", buyer_salt, buyer_hash, "", "2026-11-04"),
        ]
        conn.executemany(
            "INSERT INTO users (id, sort_order, role, name, email, phone, salt, password_hash, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            users,
        )

        properties = [
            ("prop_1", 6, "10 Marla Modern Villa in DHA Phase 5", "Lahore", "Street 14, Block K, DHA Phase 5, Lahore", 38500000, 2250, "10 Marla (2,250 Sq. Ft.)", "House", "Available", 4, "own_1", "Brand new double-story designer villa with spacious lounge, modern kitchen, and car porch.", "2026-11-10"),
            ("prop_2", 5, "3 Bed Sea-View Luxury Apartment", "Karachi", "Marine Drive, Block 4, Clifton, Karachi", 24500000, 1850, "1,850 Sq. Ft.", "Apartment", "Available", 3, "own_2", "High-floor sea-facing apartment with 24/7 security, standby generator, and covered parking.", "2026-11-12"),
            ("prop_3", 4, "1 Kanal Margalla View House", "Islamabad", "Street 22, Sector F-10/3, Islamabad", 85000000, 4500, "1 Kanal (4,500 Sq. Ft.)", "House", "Available", 5, "own_3", "Prime location corner house with lush lawn, servant quarter, and scenic Margalla Hills view.", "2026-11-14"),
            ("prop_4", 3, "5 Marla Prime Corner Residential Plot", "Rawalpindi", "Phase 8, Sector B, Bahria Town, Rawalpindi", 8200000, 1125, "5 Marla (1,125 Sq. Ft.)", "Plot", "Available", 0, "own_1", "Levelled possession plot near park and mosque, ideal for immediate family home construction.", "2026-11-15"),
            ("prop_5", 2, "Commercial Office Floor in Gulberg III", "Lahore", "Main Boulevard, Gulberg III, Lahore", 49000000, 3200, "3,200 Sq. Ft.", "Commercial", "Available", 0, "own_1", "Ready-to-move corporate office floor with glass partitions, elevator access, and basement parking.", "2026-11-16"),
            ("prop_6", 1, "7 Marla Family Home in Model Town", "Multan", "Block C, Model Town, Multan", 16500000, 1575, "7 Marla (1,575 Sq. Ft.)", "House", "Sold", 3, "own_2", "Well-maintained single-family home close to schools and main market.", "2026-11-18"),
        ]
        conn.executemany(
            "INSERT INTO properties (id, sort_order, title, city, address, price, size_sqft, size_label, type, status, bedrooms, owner_id, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            properties,
        )

        photos = [
            ("ph_1", 7, "prop_1", IMG["villa"], "Front Elevation - DHA Phase 5 Villa", 1, "2026-11-10"),
            ("ph_2", 6, "prop_1", IMG["interior"], "Sunlit Main Living Lounge", 0, "2026-11-10"),
            ("ph_3", 5, "prop_2", IMG["apartment"], "Clifton Sea-View Residential Tower", 1, "2026-11-12"),
            ("ph_4", 4, "prop_3", IMG["house"], "1 Kanal Estate Front Facade - F-10/3 Islamabad", 1, "2026-11-14"),
            ("ph_5", 3, "prop_4", IMG["plot"], "Corner Parcel & Surroundings - Bahria Town", 1, "2026-11-15"),
            ("ph_6", 2, "prop_5", IMG["commercial"], "Gulberg III Corporate Office Tower", 1, "2026-11-16"),
            ("ph_7", 1, "prop_6", IMG["villa"], "Model Town Family Home Exterior", 1, "2026-11-18"),
        ]
        conn.executemany(
            "INSERT INTO photos (id, sort_order, property_id, url, caption, is_cover, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            photos,
        )

        inquiries = [
            ("inq_1", 2, "prop_1", "usr_buyer1", "Sara Khan", "buyer@commandercity.pk", "0345-2233445", "Is the price negotiable for a serious cash buyer? Also please confirm gas and electricity meters.", "Yes, slightly negotiable. Both gas and electricity meters are installed.", "In Progress", "2026-11-20"),
            ("inq_2", 1, "prop_2", "usr_buyer1", "Sara Khan", "buyer@commandercity.pk", "0345-2233445", "What are the monthly society maintenance charges for this apartment?", "", "New", "2026-11-22"),
        ]
        conn.executemany(
            "INSERT INTO inquiries (id, sort_order, property_id, buyer_id, buyer_name, buyer_email, buyer_phone, message, reply, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            inquiries,
        )

        visits = [
            ("vis_1", 2, "prop_1", "usr_buyer1", "Sara Khan", "0345-2233445", "2026-12-15", "15:00", "Family visit to check bedrooms and lawn.", "Scheduled", "2026-11-21"),
            ("vis_2", 1, "prop_4", "usr_buyer1", "Sara Khan", "0345-2233445", "2026-12-18", "11:30", "Inspect plot corner boundaries and street width.", "Scheduled", "2026-11-23"),
        ]
        conn.executemany(
            "INSERT INTO visits (id, sort_order, property_id, buyer_id, visitor_name, visitor_phone, visit_date, visit_time, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            visits,
        )

        consultations = [
            ("con_1", 2, "Hamza Tariq", "0300-8877665", "hamza.t@example.com", "Lahore", "Property Valuation", "Requesting an official market appraisal for a 1 Kanal plot in DHA Phase 6.", "In Progress", "2026-11-24"),
            ("con_2", 1, "Nadia Farooq", "0322-4455667", "nadia.f@example.com", "Islamabad", "Portfolio Management", "Looking for full agency management for two rental apartments in Sector F-11.", "New", "2026-11-25"),
        ]
        conn.executemany(
            "INSERT INTO consultations (id, sort_order, full_name, phone, email, city, service_type, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            consultations,
        )

    @staticmethod
    def _row_to_dict(table_name: str, row: sqlite3.Row) -> dict[str, Any]:
        d = dict(row)
        d.pop("sort_order", None)
        if table_name == "photos":
            d["is_cover"] = bool(d.get("is_cover"))
        return d

    def _next_sort_order(self, conn: sqlite3.Connection, table_name: str) -> int:
        res = conn.execute(f"SELECT COALESCE(MAX(sort_order), 0) + 1 FROM {table_name}").fetchone()
        return int(res[0])

    def get_table(self, table_name: str) -> list[dict[str, Any]]:
        if table_name not in BUSINESS_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")
        with self._lock, self._connect() as conn:
            rows = conn.execute(f"SELECT * FROM {table_name} ORDER BY sort_order DESC").fetchall()
            return [self._row_to_dict(table_name, r) for r in rows]

    def find_by_id(self, table_name: str, row_id: str) -> dict[str, Any] | None:
        if table_name not in BUSINESS_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")
        with self._lock, self._connect() as conn:
            row = conn.execute(f"SELECT * FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
            return self._row_to_dict(table_name, row) if row else None

    def insert_row(self, table_name: str, prefix: str, row_data: dict[str, Any]) -> dict[str, Any]:
        if table_name not in BUSINESS_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")
        row_id = make_id(prefix)
        created_at = today_iso()
        with self._lock, self._connect() as conn:
            sort_order = self._next_sort_order(conn, table_name)
            if table_name == "properties":
                conn.execute(
                    """
                    INSERT INTO properties (id, sort_order, title, city, address, price, size_sqft, size_label, type, status, bedrooms, owner_id, description, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        str(row_data.get("title", "")).strip(),
                        str(row_data.get("city", "")).strip(),
                        str(row_data.get("address", "")).strip(),
                        float(_safe_float(row_data.get("price"))),
                        float(_safe_float(row_data.get("size_sqft"))),
                        str(row_data.get("size_label", "")).strip(),
                        str(row_data.get("type", "House")),
                        str(row_data.get("status", "Available")),
                        _safe_int(row_data.get("bedrooms")),
                        str(row_data.get("owner_id", "")),
                        str(row_data.get("description", "")).strip(),
                        created_at,
                    ),
                )
            elif table_name == "photos":
                prop_id = str(row_data.get("property_id", ""))
                is_cover = 1 if row_data.get("is_cover") else 0
                if is_cover:
                    conn.execute("UPDATE photos SET is_cover = 0 WHERE property_id = ?", (prop_id,))
                conn.execute(
                    """
                    INSERT INTO photos (id, sort_order, property_id, url, caption, is_cover, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        prop_id,
                        str(row_data.get("url", "")).strip(),
                        str(row_data.get("caption", "")).strip(),
                        is_cover,
                        created_at,
                    ),
                )
            elif table_name == "owners":
                conn.execute(
                    """
                    INSERT INTO owners (id, sort_order, user_id, name, phone, email, city, address, cnic, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        str(row_data.get("user_id", "")),
                        str(row_data.get("name", "")).strip(),
                        str(row_data.get("phone", "")).strip(),
                        str(row_data.get("email", "")).strip(),
                        str(row_data.get("city", "")).strip(),
                        str(row_data.get("address", "")).strip(),
                        str(row_data.get("cnic", "")).strip(),
                        created_at,
                    ),
                )
            elif table_name == "inquiries":
                conn.execute(
                    """
                    INSERT INTO inquiries (id, sort_order, property_id, buyer_id, buyer_name, buyer_email, buyer_phone, message, reply, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        str(row_data.get("property_id", "")),
                        str(row_data.get("buyer_id", "")),
                        str(row_data.get("buyer_name", "")).strip(),
                        str(row_data.get("buyer_email", "")).strip(),
                        str(row_data.get("buyer_phone", "")).strip(),
                        str(row_data.get("message", "")).strip(),
                        str(row_data.get("reply", "")).strip(),
                        str(row_data.get("status", "New")),
                        created_at,
                    ),
                )
            elif table_name == "visits":
                conn.execute(
                    """
                    INSERT INTO visits (id, sort_order, property_id, buyer_id, visitor_name, visitor_phone, visit_date, visit_time, notes, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        str(row_data.get("property_id", "")),
                        str(row_data.get("buyer_id", "")),
                        str(row_data.get("visitor_name", "")).strip(),
                        str(row_data.get("visitor_phone", "")).strip(),
                        str(row_data.get("visit_date", "")),
                        str(row_data.get("visit_time", "")),
                        str(row_data.get("notes", "")).strip(),
                        str(row_data.get("status", "Scheduled")),
                        created_at,
                    ),
                )
            elif table_name == "consultations":
                conn.execute(
                    """
                    INSERT INTO consultations (id, sort_order, full_name, phone, email, city, service_type, message, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row_id,
                        sort_order,
                        str(row_data.get("full_name", "")).strip(),
                        str(row_data.get("phone", "")).strip(),
                        str(row_data.get("email", "")).strip(),
                        str(row_data.get("city", "")).strip(),
                        str(row_data.get("service_type", "Property Valuation")).strip(),
                        str(row_data.get("message", "")).strip(),
                        str(row_data.get("status", "New")),
                        created_at,
                    ),
                )
            row = conn.execute(f"SELECT * FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
            return self._row_to_dict(table_name, row)

    def update_row(self, table_name: str, row_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if table_name not in BUSINESS_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")
        allowed_fields = {
            "properties": {"title", "city", "address", "price", "size_sqft", "size_label", "type", "status", "bedrooms", "owner_id", "description"},
            "photos": {"property_id", "url", "caption", "is_cover"},
            "owners": {"user_id", "name", "phone", "email", "city", "address", "cnic"},
            "inquiries": {"property_id", "buyer_id", "buyer_name", "buyer_email", "buyer_phone", "message", "reply", "status"},
            "visits": {"property_id", "buyer_id", "visitor_name", "visitor_phone", "visit_date", "visit_time", "notes", "status"},
            "consultations": {"full_name", "phone", "email", "city", "service_type", "message", "status"},
        }[table_name]

        with self._lock, self._connect() as conn:
            existing = conn.execute(f"SELECT * FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
            if not existing:
                return None

            clean_updates: dict[str, Any] = {}
            for key, value in updates.items():
                if key not in allowed_fields:
                    continue
                if key == "is_cover":
                    clean_updates[key] = 1 if value else 0
                elif key in ("price", "size_sqft"):
                    clean_updates[key] = _safe_float(value)
                elif key == "bedrooms":
                    clean_updates[key] = _safe_int(value)
                elif isinstance(value, str):
                    clean_updates[key] = value.strip() if key not in ("visit_date", "visit_time") else value
                else:
                    clean_updates[key] = value

            if table_name == "photos" and clean_updates.get("is_cover") == 1:
                prop_id = clean_updates.get("property_id", existing["property_id"])
                conn.execute("UPDATE photos SET is_cover = 0 WHERE property_id = ? AND id != ?", (prop_id, row_id))

            if clean_updates:
                assignments = ", ".join(f"{col} = ?" for col in clean_updates)
                values = list(clean_updates.values()) + [row_id]
                conn.execute(f"UPDATE {table_name} SET {assignments} WHERE id = ?", values)

            updated = conn.execute(f"SELECT * FROM {table_name} WHERE id = ?", (row_id,)).fetchone()
            return self._row_to_dict(table_name, updated) if updated else None

    def delete_row(self, table_name: str, row_id: str) -> bool:
        if table_name not in BUSINESS_TABLES:
            raise ValueError(f"Unsupported table: {table_name}")
        with self._lock, self._connect() as conn:
            cur = conn.execute(f"DELETE FROM {table_name} WHERE id = ?", (row_id,))
            if cur.rowcount == 0:
                return False
            if table_name == "properties":
                conn.execute("DELETE FROM photos WHERE property_id = ?", (row_id,))
                conn.execute("DELETE FROM inquiries WHERE property_id = ?", (row_id,))
                conn.execute("DELETE FROM visits WHERE property_id = ?", (row_id,))
            return True

    def get_unique_cities(self) -> list[str]:
        cities = set(DEFAULT_CITIES)
        for prop in self.get_table("properties"):
            city = (prop.get("city") or "").strip()
            if city:
                cities.add(city)
        return sorted(cities)

    def get_bootstrap_data(self, session: dict[str, Any] | None) -> dict[str, Any]:
        """Return tables scoped strictly to the authenticated user's role."""
        properties = self.get_table("properties")
        photos = self.get_table("photos")
        all_owners = self.get_table("owners")

        if not session:
            # Public portfolio only exposes owner display name/phone for gallery modal
            public_owners = [
                {"id": o["id"], "name": o["name"], "phone": o["phone"]}
                for o in all_owners
            ]
            return {
                "session": None,
                "properties": properties,
                "photos": photos,
                "owners": public_owners,
                "inquiries": [],
                "visits": [],
                "cities": self.get_unique_cities(),
            }

        role = session.get("role")
        if role == "agent":
            return {
                "session": session,
                "properties": properties,
                "photos": photos,
                "owners": all_owners,
                "inquiries": self.get_table("inquiries"),
                "visits": self.get_table("visits"),
                "consultations": self.get_table("consultations"),
                "cities": self.get_unique_cities(),
            }

        if role == "owner":
            owner_id = session.get("owner_id", "")
            owned_prop_ids = {p["id"] for p in properties if p.get("owner_id") == owner_id}
            inquiries = [i for i in self.get_table("inquiries") if i.get("property_id") in owned_prop_ids]
            visits = [v for v in self.get_table("visits") if v.get("property_id") in owned_prop_ids]
            public_owners = [
                {"id": o["id"], "name": o["name"], "phone": o["phone"]}
                for o in all_owners
            ]
            return {
                "session": session,
                "properties": properties,
                "photos": photos,
                "owners": public_owners,
                "inquiries": inquiries,
                "visits": visits,
                "cities": self.get_unique_cities(),
            }

        # Buyer role
        buyer_id = session.get("id", "")
        buyer_email = session.get("email", "")
        buyer_phone = session.get("phone", "")
        inquiries = [
            i for i in self.get_table("inquiries")
            if i.get("buyer_id") == buyer_id or (i.get("buyer_email") and i.get("buyer_email") == buyer_email)
        ]
        visits = [
            v for v in self.get_table("visits")
            if v.get("buyer_id") == buyer_id or (buyer_phone and v.get("visitor_phone") == buyer_phone)
        ]
        public_owners = [
            {"id": o["id"], "name": o["name"], "phone": o["phone"]}
            for o in all_owners
        ]
        return {
            "session": session,
            "properties": properties,
            "photos": photos,
            "owners": public_owners,
            "inquiries": inquiries,
            "visits": visits,
            "cities": self.get_unique_cities(),
        }

    # ---------- Extended Database Queries for Multi-Page Views ----------

    def get_filtered_properties(self, filters: dict[str, Any] | None = None) -> dict[str, Any]:
        """Run SQL-level filtering and sorting on the properties table."""
        f = filters or {}
        clauses: list[str] = []
        params: list[Any] = []

        keyword = str(f.get("keyword") or "").strip().lower()
        city = str(f.get("city") or "").strip().lower()
        prop_type = str(f.get("type") or "").strip().lower()
        status = str(f.get("status") or "").strip().lower()

        if city and city != "all":
            clauses.append("LOWER(TRIM(city)) = ?")
            params.append(city)
        if prop_type and prop_type != "all":
            clauses.append("LOWER(TRIM(type)) = ?")
            params.append(prop_type)
        if status and status != "all":
            clauses.append("LOWER(TRIM(status)) = ?")
            params.append(status)

        for key, expr in (
            ("minPrice", "price >= ?"),
            ("maxPrice", "price <= ?"),
            ("minSize", "size_sqft >= ?"),
            ("maxSize", "size_sqft <= ?"),
        ):
            raw = f.get(key)
            if raw not in (None, ""):
                try:
                    clauses.append(expr)
                    params.append(float(raw))
                except (TypeError, ValueError):
                    pass

        raw_beds = f.get("minBeds")
        if raw_beds not in (None, "", "all"):
            try:
                clauses.append("bedrooms >= ?")
                params.append(int(raw_beds))
            except (TypeError, ValueError):
                pass

        if keyword:
            like_val = f"%{keyword}%"
            clauses.append(
                "(LOWER(title) LIKE ? OR LOWER(city) LIKE ? OR LOWER(address) LIKE ? "
                "OR LOWER(type) LIKE ? OR LOWER(size_label) LIKE ? OR LOWER(description) LIKE ?)"
            )
            params.extend([like_val] * 6)

        sort_map = {
            "newest": "sort_order DESC",
            "price_asc": "price ASC, sort_order DESC",
            "price_desc": "price DESC, sort_order DESC",
            "size_desc": "size_sqft DESC, sort_order DESC",
        }
        order_sql = sort_map.get(str(f.get("sort") or "newest"), "sort_order DESC")
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        with self._lock, self._connect() as conn:
            total_count = int(conn.execute("SELECT COUNT(*) FROM properties").fetchone()[0])
            rows = conn.execute(
                f"SELECT * FROM properties {where_sql} ORDER BY {order_sql}",
                params,
            ).fetchall()
            items = [self._row_to_dict("properties", r) for r in rows]

            photos_rows = conn.execute("SELECT * FROM photos ORDER BY is_cover DESC, sort_order DESC").fetchall()
            photos_by_prop: dict[str, list[dict[str, Any]]] = {}
            for pr in photos_rows:
                pd = self._row_to_dict("photos", pr)
                photos_by_prop.setdefault(pd["property_id"], []).append(pd)

            for item in items:
                p_photos = photos_by_prop.get(item["id"], [])
                item["cover_url"] = p_photos[0]["url"] if p_photos else IMG["villa"]
                item["photo_count"] = len(p_photos)

        return {
            "total": total_count,
            "count": len(items),
            "properties": items,
            "cities": self.get_unique_cities(),
        }

    def get_property_detail(self, property_id: str) -> dict[str, Any] | None:
        """Fetch a single property with its gallery photos, owner summary, and activity counts."""
        with self._lock, self._connect() as conn:
            prop_row = conn.execute("SELECT * FROM properties WHERE id = ?", (property_id,)).fetchone()
            if not prop_row:
                return None
            prop = self._row_to_dict("properties", prop_row)

            photo_rows = conn.execute(
                "SELECT * FROM photos WHERE property_id = ? ORDER BY is_cover DESC, sort_order DESC",
                (property_id,),
            ).fetchall()
            photos = [self._row_to_dict("photos", r) for r in photo_rows]

            owner_row = conn.execute(
                "SELECT id, name, phone, city FROM owners WHERE id = ?",
                (prop.get("owner_id", ""),),
            ).fetchone()
            owner = dict(owner_row) if owner_row else None

            inq_count = int(
                conn.execute("SELECT COUNT(*) FROM inquiries WHERE property_id = ?", (property_id,)).fetchone()[0]
            )
            vis_count = int(
                conn.execute("SELECT COUNT(*) FROM visits WHERE property_id = ?", (property_id,)).fetchone()[0]
            )

            related_rows = conn.execute(
                "SELECT * FROM properties WHERE id != ? AND (LOWER(city) = LOWER(?) OR LOWER(type) = LOWER(?)) ORDER BY sort_order DESC LIMIT 3",
                (property_id, prop.get("city", ""), prop.get("type", "")),
            ).fetchall()
            related = [self._row_to_dict("properties", r) for r in related_rows]
            for rel in related:
                cover_row = conn.execute(
                    "SELECT url FROM photos WHERE property_id = ? ORDER BY is_cover DESC, sort_order DESC LIMIT 1",
                    (rel["id"],),
                ).fetchone()
                rel["cover_url"] = cover_row["url"] if cover_row else IMG["villa"]

        return {
            "property": prop,
            "photos": photos,
            "owner": owner,
            "inquiry_count": inq_count,
            "visit_count": vis_count,
            "related": related,
        }

    def create_public_inquiry(self, payload: dict[str, Any], session: dict[str, Any] | None) -> dict[str, Any]:
        """Insert a buyer/visitor inquiry into SQLite after verifying the property exists."""
        prop_id = str(payload.get("property_id") or "").strip()
        if not prop_id or not self.find_by_id("properties", prop_id):
            return {"ok": False, "error": "Selected property was not found."}

        buyer_name = str(payload.get("buyer_name") or (session["name"] if session else "")).strip()
        buyer_email = str(payload.get("buyer_email") or (session["email"] if session else "")).strip()
        buyer_phone = str(payload.get("buyer_phone") or (session["phone"] if session else "")).strip()
        message = str(payload.get("message") or "").strip()

        if not buyer_name or not message:
            return {"ok": False, "error": "Your name and inquiry message are required."}
        if not buyer_phone and not buyer_email:
            return {"ok": False, "error": "Please provide a phone number or email address."}

        buyer_id = session["id"] if session and session.get("role") == "buyer" else ""
        row = self.insert_row(
            "inquiries",
            "inq",
            {
                "property_id": prop_id,
                "buyer_id": buyer_id,
                "buyer_name": buyer_name,
                "buyer_email": buyer_email,
                "buyer_phone": buyer_phone,
                "message": message,
                "reply": "",
                "status": "New",
            },
        )
        return {"ok": True, "inquiry": row}

    def create_public_visit(self, payload: dict[str, Any], session: dict[str, Any] | None) -> dict[str, Any]:
        """Insert a site visit booking into SQLite after verifying the property exists."""
        prop_id = str(payload.get("property_id") or "").strip()
        if not prop_id or not self.find_by_id("properties", prop_id):
            return {"ok": False, "error": "Selected property was not found."}

        visitor_name = str(payload.get("visitor_name") or (session["name"] if session else "")).strip()
        visitor_phone = str(payload.get("visitor_phone") or (session["phone"] if session else "")).strip()
        visit_date = str(payload.get("visit_date") or "").strip()
        visit_time = str(payload.get("visit_time") or "").strip()
        notes = str(payload.get("notes") or "").strip()

        if not visitor_name or not visitor_phone or not visit_date or not visit_time:
            return {"ok": False, "error": "Visitor name, phone, preferred date, and time are required."}

        buyer_id = session["id"] if session and session.get("role") == "buyer" else ""
        row = self.insert_row(
            "visits",
            "vis",
            {
                "property_id": prop_id,
                "buyer_id": buyer_id,
                "visitor_name": visitor_name,
                "visitor_phone": visitor_phone,
                "visit_date": visit_date,
                "visit_time": visit_time,
                "notes": notes,
                "status": "Scheduled",
            },
        )
        return {"ok": True, "visit": row}

    def create_consultation(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Insert an agency consultation / property valuation request into SQLite."""
        full_name = str(payload.get("full_name") or "").strip()
        phone = str(payload.get("phone") or "").strip()
        email = str(payload.get("email") or "").strip()
        city = str(payload.get("city") or "").strip()
        service_type = str(payload.get("service_type") or "Property Valuation").strip()
        message = str(payload.get("message") or "").strip()

        if not full_name or not phone or not message:
            return {"ok": False, "error": "Full name, phone number, and details are required."}

        row = self.insert_row(
            "consultations",
            "con",
            {
                "full_name": full_name,
                "phone": phone,
                "email": email,
                "city": city or "Lahore",
                "service_type": service_type,
                "message": message,
                "status": "New",
            },
        )
        return {"ok": True, "consultation": row}

    def get_public_directory_summary(self) -> dict[str, Any]:
        """Return registered agency advisors and live city portfolio totals from SQLite."""
        with self._lock, self._connect() as conn:
            agent_rows = conn.execute(
                "SELECT id, name, email, phone, created_at FROM users WHERE role = 'agent' ORDER BY sort_order DESC"
            ).fetchall()
            agents = [dict(r) for r in agent_rows]

            city_rows = conn.execute(
                """
                SELECT city,
                       COUNT(*) AS total_listings,
                       SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) AS available_listings,
                       COALESCE(SUM(price), 0) AS total_value
                FROM properties
                GROUP BY city
                ORDER BY total_value DESC
                """
            ).fetchall()
            city_stats = [dict(r) for r in city_rows]

            consultation_count = int(conn.execute("SELECT COUNT(*) FROM consultations").fetchone()[0])

        return {
            "agents": agents,
            "city_stats": city_stats,
            "consultation_count": consultation_count,
        }

    def get_report_data(self, session: dict[str, Any] | None) -> dict[str, Any]:
        """Build SQL-aggregated portfolio valuation and activity report scoped by role."""
        role = session.get("role") if session else "public"
        owner_id = session.get("owner_id", "") if session else ""

        with self._lock, self._connect() as conn:
            if role == "owner" and owner_id:
                prop_where = "WHERE p.owner_id = ?"
                prop_params: list[Any] = [owner_id]
            else:
                prop_where = ""
                prop_params = []

            summary_row = conn.execute(
                f"""
                SELECT COUNT(*) AS total_properties,
                       COALESCE(SUM(p.price), 0) AS total_value,
                       COALESCE(SUM(p.size_sqft), 0) AS total_sqft,
                       SUM(CASE WHEN p.status = 'Available' THEN 1 ELSE 0 END) AS available_count,
                       SUM(CASE WHEN p.status = 'Sold' THEN 1 ELSE 0 END) AS sold_count,
                       SUM(CASE WHEN p.status = 'Rented' THEN 1 ELSE 0 END) AS rented_count
                FROM properties p
                {prop_where}
                """,
                prop_params,
            ).fetchone()

            by_city = [
                dict(r)
                for r in conn.execute(
                    f"""
                    SELECT p.city,
                           COUNT(*) AS count,
                           COALESCE(SUM(p.price), 0) AS total_value,
                           COALESCE(SUM(p.size_sqft), 0) AS total_sqft
                    FROM properties p
                    {prop_where}
                    GROUP BY p.city
                    ORDER BY total_value DESC
                    """,
                    prop_params,
                ).fetchall()
            ]

            by_type = [
                dict(r)
                for r in conn.execute(
                    f"""
                    SELECT p.type,
                           COUNT(*) AS count,
                           COALESCE(SUM(p.price), 0) AS total_value
                    FROM properties p
                    {prop_where}
                    GROUP BY p.type
                    ORDER BY count DESC
                    """,
                    prop_params,
                ).fetchall()
            ]

            prop_rows = conn.execute(
                f"""
                SELECT p.*, o.name AS owner_name
                FROM properties p
                LEFT JOIN owners o ON o.id = p.owner_id
                {prop_where}
                ORDER BY p.sort_order DESC
                """,
                prop_params,
            ).fetchall()
            properties = []
            for r in prop_rows:
                d = dict(r)
                d.pop("sort_order", None)
                properties.append(d)

            inquiries: list[dict[str, Any]] = []
            visits: list[dict[str, Any]] = []
            consultations: list[dict[str, Any]] = []

            if role == "agent":
                inquiries = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT i.*, p.title AS property_title
                        FROM inquiries i
                        LEFT JOIN properties p ON p.id = i.property_id
                        ORDER BY i.sort_order DESC
                        """
                    ).fetchall()
                ]
                visits = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT v.*, p.title AS property_title
                        FROM visits v
                        LEFT JOIN properties p ON p.id = v.property_id
                        ORDER BY v.sort_order DESC
                        """
                    ).fetchall()
                ]
                consultations = self.get_table("consultations")
            elif role == "owner" and owner_id:
                inquiries = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT i.*, p.title AS property_title
                        FROM inquiries i
                        JOIN properties p ON p.id = i.property_id
                        WHERE p.owner_id = ?
                        ORDER BY i.sort_order DESC
                        """,
                        (owner_id,),
                    ).fetchall()
                ]
                visits = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT v.*, p.title AS property_title
                        FROM visits v
                        JOIN properties p ON p.id = v.property_id
                        WHERE p.owner_id = ?
                        ORDER BY v.sort_order DESC
                        """,
                        (owner_id,),
                    ).fetchall()
                ]
            elif role == "buyer" and session:
                buyer_id = session.get("id", "")
                buyer_email = session.get("email", "")
                buyer_phone = session.get("phone", "")
                inquiries = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT i.*, p.title AS property_title
                        FROM inquiries i
                        LEFT JOIN properties p ON p.id = i.property_id
                        WHERE i.buyer_id = ? OR (i.buyer_email != '' AND i.buyer_email = ?)
                        ORDER BY i.sort_order DESC
                        """,
                        (buyer_id, buyer_email),
                    ).fetchall()
                ]
                visits = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT v.*, p.title AS property_title
                        FROM visits v
                        LEFT JOIN properties p ON p.id = v.property_id
                        WHERE v.buyer_id = ? OR (? != '' AND v.visitor_phone = ?)
                        ORDER BY v.sort_order DESC
                        """,
                        (buyer_id, buyer_phone, buyer_phone),
                    ).fetchall()
                ]

        return {
            "generated_at": today_iso(),
            "scope": role,
            "session": session,
            "summary": dict(summary_row) if summary_row else {},
            "by_city": by_city,
            "by_type": by_type,
            "properties": properties,
            "inquiries": inquiries,
            "visits": visits,
            "consultations": consultations,
        }

    # ---------- Auth & Session Management ----------

    @staticmethod
    def _safe_session_user(user_row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": user_row["id"],
            "role": user_row["role"],
            "name": user_row["name"],
            "email": user_row["email"],
            "phone": user_row["phone"] or "",
            "owner_id": user_row["owner_id"] or "",
        }

    def get_session(self, token: str | None) -> dict[str, Any] | None:
        if not token:
            return None
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT u.* FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
            return self._safe_session_user(row) if row else None

    def create_session(self, user_id: str) -> str:
        token = generate_session_token()
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                (token, user_id, today_iso()),
            )
        return token

    def delete_session(self, token: str | None) -> None:
        if not token:
            return
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (token,))

    def authenticate_user(self, email: str, password: str, expected_role: str | None) -> dict[str, Any]:
        from .security import verify_password

        clean_email = (email or "").strip().lower()
        with self._lock, self._connect() as conn:
            user = conn.execute(
                "SELECT * FROM users WHERE LOWER(email) = ?",
                (clean_email,),
            ).fetchone()

        if not user:
            return {"ok": False, "error": "Invalid email or password."}

        if expected_role and user["role"] != expected_role:
            role_name = user["role"]
            return {
                "ok": False,
                "error": f'This account belongs to the "{role_name.upper()}" portal. Please switch to the {role_name} tab.',
            }

        if not verify_password(password, user["salt"], user["password_hash"]):
            return {"ok": False, "error": "Invalid email or password."}

        session = self._safe_session_user(user)
        token = self.create_session(user["id"])
        return {"ok": True, "session": session, "token": token}

    def register_user(
        self,
        *,
        role: str,
        name: str,
        email: str,
        phone: str = "",
        city: str = "Lahore",
        address: str = "",
        password: str = "",
    ) -> dict[str, Any]:
        clean_email = (email or "").strip().lower()
        clean_name = (name or "").strip()

        if role not in ("agent", "owner", "buyer"):
            return {"ok": False, "error": "Please select a valid role (Agent, Owner, or Buyer)."}
        if not clean_name or not clean_email:
            return {"ok": False, "error": "Full name and email are required."}
        if not password or len(password) < 6:
            return {"ok": False, "error": "Password must be at least 6 characters long for safety."}

        with self._lock, self._connect() as conn:
            exists = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(email) = ?",
                (clean_email,),
            ).fetchone()
            if exists:
                return {"ok": False, "error": "An account with this email already exists."}

            salt, pw_hash = hash_password(password)
            new_user_id = make_id("usr")
            created_at = today_iso()
            owner_id = ""

            if role == "owner":
                owner_id = make_id("own")
                owner_sort = self._next_sort_order(conn, "owners")
                conn.execute(
                    """
                    INSERT INTO owners (id, sort_order, user_id, name, phone, email, city, address, cnic, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        owner_id,
                        owner_sort,
                        new_user_id,
                        clean_name,
                        (phone or "").strip(),
                        clean_email,
                        (city or "Lahore").strip(),
                        (address or "").strip(),
                        "",
                        created_at,
                    ),
                )

            user_sort = self._next_sort_order(conn, "users")
            conn.execute(
                """
                INSERT INTO users (id, sort_order, role, name, email, phone, salt, password_hash, owner_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_user_id,
                    user_sort,
                    role,
                    clean_name,
                    clean_email,
                    (phone or "").strip(),
                    salt,
                    pw_hash,
                    owner_id,
                    created_at,
                ),
            )
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (new_user_id,)).fetchone()
            session = self._safe_session_user(user_row)

        token = self.create_session(new_user_id)
        return {"ok": True, "session": session, "token": token}
