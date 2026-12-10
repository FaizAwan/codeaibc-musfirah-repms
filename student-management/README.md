# Student Management System

A REST API built with Flask, SQLAlchemy and SQLite for managing students, courses and enrollments, plus a simple HTML/JavaScript front end that calls the API.

## Features

- Students, courses and enrollments with full CRUD endpoints
- Input validation with clear 4xx JSON errors
- Unique constraints (student email, course code, one enrollment per student per course)
- Consistent JSON error responses for every failure
- Pytest unit and integration tests using an in-memory database
- Static front end served by Flask at `/`

## Project structure

```
student-management/
  app/
    __init__.py        application factory
    config.py          configuration (env-driven)
    extensions.py      SQLAlchemy instance
    models.py          Student, Course, Enrollment models
    validators.py      input validation helpers
    errors.py          JSON error handling
    routes/            blueprints for students, courses, enrollments
  static/              HTML, CSS and JS front end
  tests/               pytest suite
  run.py               development entry point
  requirements.txt
```

## Setup and run

1. Create and activate a virtual environment:

   ```bash
   python -m venv .venv
   # Windows
   .venv\Scripts\activate
   # macOS / Linux
   source .venv/bin/activate
   ```

2. Install dependencies:

   ```bash
   pip install -r requirements.txt
   ```

3. Start the server:

   ```bash
   python run.py
   ```

4. Open http://127.0.0.1:5000 in your browser for the front end.

The SQLite database file `students.db` is created automatically on first run.

## Optional configuration

Set these environment variables before starting the app:

| Variable       | Purpose                              | Default                     |
|----------------|--------------------------------------|-----------------------------|
| `DATABASE_URL` | SQLAlchemy database URL              | `sqlite:///students.db`     |
| `SECRET_KEY`   | Flask secret key                     | `dev-secret-change-me`      |

## API endpoints

Base URL: `http://127.0.0.1:5000/api`

| Method | Path                       | Description                          |
|--------|----------------------------|--------------------------------------|
| GET    | `/health`                  | Health check                         |
| GET    | `/students`                | List students                        |
| POST   | `/students`                | Create a student                     |
| GET    | `/students/<id>`           | Get one student                      |
| PATCH  | `/students/<id>`           | Update a student                     |
| DELETE | `/students/<id>`           | Delete a student (and enrollments)   |
| GET    | `/courses`                 | List courses                         |
| POST   | `/courses`                 | Create a course                      |
| GET    | `/courses/<id>`            | Get one course                       |
| PATCH  | `/courses/<id>`            | Update a course                      |
| DELETE | `/courses/<id>`            | Delete a course (and enrollments)    |
| GET    | `/enrollments`             | List enrollments (filter by `student_id` or `course_id`) |
| POST   | `/enrollments`             | Enroll a student in a course         |
| GET    | `/enrollments/<id>`        | Get one enrollment                   |
| PATCH  | `/enrollments/<id>`        | Update `status` and/or `grade`       |
| DELETE | `/enrollments/<id>`        | Remove an enrollment                 |

### Example requests

```bash
curl -X POST http://127.0.0.1:5000/api/students \
  -H "Content-Type: application/json" \
  -d '{"first_name":"Sara","last_name":"Khan","email":"sara@example.com"}'

curl -X POST http://127.0.0.1:5000/api/courses \
  -H "Content-Type: application/json" \
  -d '{"code":"CS101","title":"Intro to Programming","credits":3}'

curl -X POST http://127.0.0.1:5000/api/enrollments \
  -H "Content-Type: application/json" \
  -d '{"student_id":1,"course_id":1}'
```

### Error format

All errors return JSON:

```json
{ "error": "Student not found.", "status": 404 }
```

Validation errors use status `422`, duplicates use `409`, and missing records use `404`.

## Running the tests

```bash
pytest -v
```

The tests use an in-memory SQLite database, so they never touch `students.db`.