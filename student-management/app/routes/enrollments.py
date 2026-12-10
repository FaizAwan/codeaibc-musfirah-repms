"""Enrollment endpoints linking students to courses."""

from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError

from ..errors import ApiError
from ..extensions import db
from ..models import Course, Enrollment, Student
from ..validators import validate_enrollment, validate_enrollment_status, validate_grade, require_json

enrollments_bp = Blueprint("enrollments", __name__)


def _get_or_404(enrollment_id: int) -> Enrollment:
    enrollment = db.session.get(Enrollment, enrollment_id)
    if enrollment is None:
        raise ApiError("Enrollment not found.", 404)
    return enrollment


@enrollments_bp.get("")
def list_enrollments():
    query = Enrollment.query
    student_id = request.args.get("student_id", type=int)
    course_id = request.args.get("course_id", type=int)
    if student_id is not None:
        query = query.filter(Enrollment.student_id == student_id)
    if course_id is not None:
        query = query.filter(Enrollment.course_id == course_id)
    enrollments = query.order_by(Enrollment.id).all()
    return jsonify([e.to_dict() for e in enrollments])


@enrollments_bp.post("")
def create_enrollment():
    data = validate_enrollment(request.get_json(silent=True))
    if db.session.get(Student, data["student_id"]) is None:
        raise ApiError("Student not found.", 404)
    if db.session.get(Course, data["course_id"]) is None:
        raise ApiError("Course not found.", 404)

    enrollment = Enrollment(student_id=data["student_id"], course_id=data["course_id"])
    db.session.add(enrollment)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ApiError("Student is already enrolled in this course.", 409)
    return jsonify(enrollment.to_dict()), 201


@enrollments_bp.get("/<int:enrollment_id>")
def get_enrollment(enrollment_id: int):
    return jsonify(_get_or_404(enrollment_id).to_dict())


@enrollments_bp.patch("/<int:enrollment_id>")
def update_enrollment(enrollment_id: int):
    enrollment = _get_or_404(enrollment_id)
    data = require_json(request.get_json(silent=True))
    if "status" in data:
        enrollment.status = validate_enrollment_status(data)
    if "grade" in data:
        enrollment.grade = validate_grade(data)
    if "status" not in data and "grade" not in data:
        raise ApiError("Provide 'status' and/or 'grade' to update.", 422)
    db.session.commit()
    return jsonify(enrollment.to_dict())


@enrollments_bp.delete("/<int:enrollment_id>")
def delete_enrollment(enrollment_id: int):
    enrollment = _get_or_404(enrollment_id)
    db.session.delete(enrollment)
    db.session.commit()
    return "", 204