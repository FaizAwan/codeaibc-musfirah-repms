"""Unit tests for input validators (no database needed)."""

import pytest

from app.errors import ApiError
from app.validators import (
    validate_course,
    validate_enrollment,
    validate_enrollment_status,
    validate_grade,
    validate_student,
)


def test_student_valid_payload_normalises_email():
    data = validate_student(
        {"first_name": " Ali ", "last_name": "Raza", "email": "ALI@Example.com", "birth_date": "2003-05-01"}
    )
    assert data["first_name"] == "Ali"
    assert data["email"] == "ali@example.com"
    assert str(data["birth_date"]) == "2003-05-01"


def test_student_rejects_bad_email():
    with pytest.raises(ApiError) as exc:
        validate_student({"first_name": "A", "last_name": "B", "email": "not-an-email"})
    assert exc.value.status_code == 422


def test_student_requires_fields_on_create():
    with pytest.raises(ApiError):
        validate_student({"first_name": "A"})


def test_student_partial_update_allows_subset():
    data = validate_student({"last_name": "New"}, partial=True)
    assert data == {"last_name": "New"}


def test_student_rejects_non_object_body():
    with pytest.raises(ApiError):
        validate_student(["not", "a", "dict"])


def test_course_code_is_uppercased_and_checked():
    data = validate_course({"code": "cs101", "title": "Intro", "credits": 3})
    assert data["code"] == "CS101"
    with pytest.raises(ApiError):
        validate_course({"code": "bad code!", "title": "X", "credits": 3})


def test_course_credits_range():
    with pytest.raises(ApiError):
        validate_course({"code": "CS101", "title": "X", "credits": 0})
    with pytest.raises(ApiError):
        validate_course({"code": "CS101", "title": "X", "credits": True})


def test_enrollment_requires_positive_ints():
    assert validate_enrollment({"student_id": "2", "course_id": 5}) == {"student_id": 2, "course_id": 5}
    with pytest.raises(ApiError):
        validate_enrollment({"student_id": 0, "course_id": 5})


def test_enrollment_status_and_grade():
    assert validate_enrollment_status({"status": "completed"}) == "completed"
    with pytest.raises(ApiError):
        validate_enrollment_status({"status": "unknown"})
    assert validate_grade({"grade": 88.5}) == 88.5
    assert validate_grade({}) is None
    with pytest.raises(ApiError):
        validate_grade({"grade": 120})