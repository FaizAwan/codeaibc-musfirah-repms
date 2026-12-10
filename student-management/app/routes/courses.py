"""Course CRUD endpoints."""

from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError

from ..errors import ApiError
from ..extensions import db
from ..models import Course
from ..validators import validate_course

courses_bp = Blueprint("courses", __name__)


def _get_or_404(course_id: int) -> Course:
    course = db.session.get(Course, course_id)
    if course is None:
        raise ApiError("Course not found.", 404)
    return course


@courses_bp.get("")
def list_courses():
    courses = Course.query.order_by(Course.code).all()
    return jsonify([c.to_dict() for c in courses])


@courses_bp.post("")
def create_course():
    data = validate_course(request.get_json(silent=True))
    course = Course(**data)
    db.session.add(course)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ApiError("A course with this code already exists.", 409)
    return jsonify(course.to_dict()), 201


@courses_bp.get("/<int:course_id>")
def get_course(course_id: int):
    return jsonify(_get_or_404(course_id).to_dict())


@courses_bp.put("/<int:course_id>")
@courses_bp.patch("/<int:course_id>")
def update_course(course_id: int):
    course = _get_or_404(course_id)
    data = validate_course(request.get_json(silent=True), partial=True)
    for key, value in data.items():
        setattr(course, key, value)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ApiError("A course with this code already exists.", 409)
    return jsonify(course.to_dict())


@courses_bp.delete("/<int:course_id>")
def delete_course(course_id: int):
    course = _get_or_404(course_id)
    db.session.delete(course)
    db.session.commit()
    return "", 204