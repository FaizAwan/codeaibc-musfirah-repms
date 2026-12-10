"""Input validation helpers. Each function raises ApiError on bad input."""

import re
from typing import Any

from .errors import ApiError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
COURSE_CODE_RE = re.compile(r"^[A-Z]{2,5}[0-9]{2,4}$")
VALID_ENROLLMENT_STATUS = ("active", "completed", "dropped")


def require_json(data: Any) -> dict:
    """Ensure the request body is a JSON object."""
    if not isinstance(data, dict):
        raise ApiError("Request body must be a JSON object.", 400)
    return data


def _clean_str(data: dict, field: str, required: bool = True, max_len: int = 120) -> str | None:
    value = data.get(field)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            raise ApiError(f"'{field}' is required.", 422)
        return None
    if not isinstance(value, str):
        raise ApiError(f"'{field}' must be a string.", 422)
    value = value.strip()
    if len(value) > max_len:
        raise ApiError(f"'{field}' must be at most {max_len} characters.", 422)
    return value


def validate_student(data: Any, partial: bool = False) -> dict:
    """Validate student payload. When partial=True, only provided fields are checked."""
    data = require_json(data)
    out: dict = {}
    required = not partial

    if "first_name" in data or required:
        out["first_name"] = _clean_str(data, "first_name", required)
    if "last_name" in data or required:
        out["last_name"] = _clean_str(data, "last_name", required)

    if "email" in data or required:
        email = _clean_str(data, "email", required, max_len=200)
        if email is not None:
            if not EMAIL_RE.match(email):
                raise ApiError("'email' is not a valid email address.", 422)
            out["email"] = email.lower()

    if "birth_date" in data:
        from datetime import date

        raw = data.get("birth_date")
        if raw in (None, ""):
            out["birth_date"] = None
        else:
            try:
                out["birth_date"] = date.fromisoformat(str(raw))
            except ValueError:
                raise ApiError("'birth_date' must be in YYYY-MM-DD format.", 422)

    return {k: v for k, v in out.items() if v is not None or k == "birth_date"}


def validate_course(data: Any, partial: bool = False) -> dict:
    """Validate course payload."""
    data = require_json(data)
    out: dict = {}
    required = not partial

    if "code" in data or required:
        code = _clean_str(data, "code", required, max_len=10)
        if code is not None:
            code = code.upper()
            if not COURSE_CODE_RE.match(code):
                raise ApiError("'code' must look like 'CS101' (2-5 letters, 2-4 digits).", 422)
            out["code"] = code

    if "title" in data or required:
        out["title"] = _clean_str(data, "title", required)

    if "credits" in data or required:
        credits = data.get("credits")
        if credits is None or isinstance(credits, bool):
            raise ApiError("'credits' is required and must be an integer.", 422)
        try:
            credits = int(credits)
        except (TypeError, ValueError):
            raise ApiError("'credits' must be an integer.", 422)
        if not 1 <= credits <= 10:
            raise ApiError("'credits' must be between 1 and 10.", 422)
        out["credits"] = credits

    return {k: v for k, v in out.items() if v is not None}


def validate_enrollment(data: Any) -> dict:
    """Validate enrollment creation payload (student_id and course_id)."""
    data = require_json(data)
    out: dict = {}
    for field in ("student_id", "course_id"):
        value = data.get(field)
        if value is None or isinstance(value, bool):
            raise ApiError(f"'{field}' is required and must be an integer.", 422)
        try:
            out[field] = int(value)
        except (TypeError, ValueError):
            raise ApiError(f"'{field}' must be an integer.", 422)
        if out[field] <= 0:
            raise ApiError(f"'{field}' must be a positive integer.", 422)
    return out


def validate_enrollment_status(data: Any) -> str:
    """Validate a status update for an enrollment."""
    data = require_json(data)
    status = data.get("status")
    if status not in VALID_ENROLLMENT_STATUS:
        raise ApiError(
            f"'status' must be one of: {', '.join(VALID_ENROLLMENT_STATUS)}.", 422
        )
    return status


def validate_grade(data: Any) -> float | None:
    """Validate an optional grade between 0 and 100."""
    data = require_json(data)
    grade = data.get("grade")
    if grade is None:
        return None
    if isinstance(grade, bool):
        raise ApiError("'grade' must be a number between 0 and 100.", 422)
    try:
        grade = float(grade)
    except (TypeError, ValueError):
        raise ApiError("'grade' must be a number between 0 and 100.", 422)
    if not 0 <= grade <= 100:
        raise ApiError("'grade' must be between 0 and 100.", 422)
    return grade