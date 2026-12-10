"""Student CRUD endpoints."""

from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError

from ..errors import ApiError
from ..extensions import db
from ..models import Student
from ..validators import validate_student

students_bp = Blueprint("students", __name__)


def _get_or_404(student_id: int) -> Student:
    student = db.session.get(Student, student_id)
    if student is None:
        raise ApiError("Student not found.", 404)
    return student


@students_bp.get("")
def list_students():
    students = Student.query.order_by(Student.last_name, Student.first_name).all()
    return jsonify([s.to_dict() for s in students])


@students_bp.post("")
def create_student():
    data = validate_student(request.get_json(silent=True))
    student = Student(**data)
    db.session.add(student)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ApiError("A student with this email already exists.", 409)
    return jsonify(student.to_dict()), 201


@students_bp.get("/<int:student_id>")
def get_student(student_id: int):
    return jsonify(_get_or_404(student_id).to_dict())


@students_bp.put("/<int:student_id>")
@students_bp.patch("/<int:student_id>")
def update_student(student_id: int):
    student = _get_or_404(student_id)
    data = validate_student(request.get_json(silent=True), partial=True)
    for key, value in data.items():
        setattr(student, key, value)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ApiError("A student with this email already exists.", 409)
    return jsonify(student.to_dict())


@students_bp.delete("/<int:student_id>")
def delete_student(student_id: int):
    student = _get_or_404(student_id)
    db.session.delete(student)
    db.session.commit()
    return "", 204