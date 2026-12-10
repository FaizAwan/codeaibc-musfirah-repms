"""Groups all API blueprints under one parent blueprint."""

from flask import Blueprint

from .students import students_bp
from .courses import courses_bp
from .enrollments import enrollments_bp

api_bp = Blueprint("api", __name__)
api_bp.register_blueprint(students_bp, url_prefix="/students")
api_bp.register_blueprint(courses_bp, url_prefix="/courses")
api_bp.register_blueprint(enrollments_bp, url_prefix="/enrollments")


@api_bp.route("/health")
def health():
    return {"status": "ok"}