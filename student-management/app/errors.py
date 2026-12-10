"""Centralised error handling so every error returns consistent JSON."""

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException


class ApiError(Exception):
    """Raised by the app for expected, user-facing errors."""

    def __init__(self, message: str, status_code: int = 400, details=None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details


def _body(message: str, status: int, details=None):
    payload = {"error": message, "status": status}
    if details is not None:
        payload["details"] = details
    return jsonify(payload), status


def register_error_handlers(app: Flask) -> None:
    """Attach JSON error handlers to the app."""

    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError):
        return _body(err.message, err.status_code, err.details)

    @app.errorhandler(HTTPException)
    def handle_http_error(err: HTTPException):
        return _body(err.description or err.name, err.code or 500)

    @app.errorhandler(Exception)
    def handle_unexpected(err: Exception):
        app.logger.exception("Unhandled error: %s", err)
        return _body("An internal server error occurred.", 500)