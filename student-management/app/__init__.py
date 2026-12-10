"""Application factory for the Student Management API."""

from flask import Flask, send_from_directory
from pathlib import Path

from .config import Config
from .extensions import db
from .errors import register_error_handlers
from .routes import api_bp

PROJECT_DIR = Path(__file__).resolve().parent.parent


def create_app(config_object: type = Config) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__, static_folder=str(PROJECT_DIR / "static"), static_url_path="")
    app.config.from_object(config_object)

    db.init_app(app)
    register_error_handlers(app)
    app.register_blueprint(api_bp, url_prefix="/api")

    with app.app_context():
        from . import models  # noqa: F401  (ensure models are registered)
        db.create_all()

    @app.route("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    return app