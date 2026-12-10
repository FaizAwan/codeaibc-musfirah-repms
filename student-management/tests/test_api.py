"""Integration tests exercising the REST endpoints end to end."""


def _student(**overrides):
    base = {"first_name": "Sara", "last_name": "Khan", "email": "sara@example.com"}
    base.update(overrides)
    return base


def _course(**overrides):
    base = {"code": "CS101", "title": "Intro to Programming", "credits": 3}
    base.update(overrides)
    return base


def test_health(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json() == {"status": "ok"}


def test_student_crud_flow(client):
    res = client.post("/api/students", json=_student())
    assert res.status_code == 201
    student = res.get_json()
    sid = student["id"]

    assert client.get(f"/api/students/{sid}").get_json()["email"] == "sara@example.com"

    res = client.patch(f"/api/students/{sid}", json={"last_name": "Ahmed"})
    assert res.get_json()["last_name"] == "Ahmed"

    assert len(client.get("/api/students").get_json()) == 1

    assert client.delete(f"/api/students/{sid}").status_code == 204
    assert client.get(f"/api/students/{sid}").status_code == 404


def test_duplicate_student_email_returns_409(client):
    client.post("/api/students", json=_student())
    res = client.post("/api/students", json=_student(first_name="Other"))
    assert res.status_code == 409
    assert "error" in res.get_json()


def test_invalid_student_returns_422_json(client):
    res = client.post("/api/students", json={"first_name": "A"})
    assert res.status_code == 422
    body = res.get_json()
    assert body["status"] == 422
    assert "error" in body


def test_non_json_body_returns_400(client):
    res = client.post("/api/students", data="plain text", content_type="text/plain")
    assert res.status_code in (400, 422)
    assert "error" in res.get_json()


def test_course_crud_and_duplicate_code(client):
    res = client.post("/api/courses", json=_course(code="math201"))
    assert res.status_code == 201
    assert res.get_json()["code"] == "MATH201"
    assert client.post("/api/courses", json=_course(code="MATH201")).status_code == 409


def test_enrollment_flow_and_constraints(client):
    sid = client.post("/api/students", json=_student()).get_json()["id"]
    cid = client.post("/api/courses", json=_course()).get_json()["id"]

    res = client.post("/api/enrollments", json={"student_id": sid, "course_id": cid})
    assert res.status_code == 201
    eid = res.get_json()["id"]

    # Duplicate enrollment rejected
    assert client.post("/api/enrollments", json={"student_id": sid, "course_id": cid}).status_code == 409

    # Missing references rejected
    assert client.post("/api/enrollments", json={"student_id": 999, "course_id": cid}).status_code == 404

    res = client.patch(f"/api/enrollments/{eid}", json={"status": "completed", "grade": 91})
    body = res.get_json()
    assert body["status"] == "completed"
    assert body["grade"] == 91

    assert client.patch(f"/api/enrollments/{eid}", json={"status": "bogus"}).status_code == 422

    listed = client.get(f"/api/enrollments?student_id={sid}").get_json()
    assert len(listed) == 1


def test_deleting_student_cascades_enrollments(client):
    sid = client.post("/api/students", json=_student()).get_json()["id"]
    cid = client.post("/api/courses", json=_course()).get_json()["id"]
    client.post("/api/enrollments", json={"student_id": sid, "course_id": cid})
    client.delete(f"/api/students/{sid}")
    assert client.get("/api/enrollments").get_json() == []


def test_unknown_route_returns_json_404(client):
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.is_json