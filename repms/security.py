"""Password hashing and session token helpers for REPMS."""

from __future__ import annotations

import hashlib
import hmac
import secrets


def generate_salt(byte_length: int = 16) -> str:
    """Return a cryptographically random hex salt."""
    return secrets.token_hex(byte_length)


def sha256_hex(text: str) -> str:
    """Return lowercase hexadecimal SHA-256 digest of UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    """Hash a password using a random salt and 6 rounds of SHA-256.

    Matches the multi-round salted SHA-256 algorithm in js/crypto.js.
    """
    clean_salt = salt or generate_salt()
    digest = sha256_hex(f"{clean_salt}:{password}")
    for _ in range(5):
        digest = sha256_hex(f"{clean_salt}:{digest}")
    return clean_salt, digest


def verify_password(password: str, salt: str, expected_hash: str) -> bool:
    """Verify a plaintext password against a stored salt and hash in constant time."""
    if not salt or not expected_hash:
        return False
    _, candidate = hash_password(password, salt)
    return hmac.compare_digest(candidate, expected_hash)


def generate_session_token() -> str:
    """Generate an opaque URL-safe session token."""
    return secrets.token_urlsafe(32)
