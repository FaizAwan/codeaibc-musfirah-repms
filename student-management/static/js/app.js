/**
 * Student Management front end. Calls the Flask API using relative URLs.
 */
(function () {
  "use strict";

  const api = {
    async request(method, url, body) {
      const opts = { method, headers: {} };
      if (body !== undefined) {
        opts.headers["Content-Type"] = "application/json";
        opts.body = JSON.stringify(body);
      }
      const res = await fetch(`api/${url}`, opts);
      if (res.status === 204) return null;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      return data;
    },
    get: (u) => api.request("GET", u),
    post: (u, b) => api.request("POST", u, b),
    patch: (u, b) => api.request("PATCH", u, b),
    del: (u) => api.request("DELETE", u),
  };

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function showAlert(message, type = "error") {
    const el = document.getElementById("alert");
    el.className = `alert ${type}`;
    el.textContent = message;
    clearTimeout(showAlert.timer);
    showAlert.timer = setTimeout(() => el.classList.add("hidden"), 4000);
  }

  async function run(fn) {
    try {
      await fn();
    } catch (err) {
      showAlert(err.message);
    }
  }

  async function loadStudents() {
    const students = await api.get("students");
    document.getElementById("students-body").innerHTML = students.length
      ? students.map((s) => `
        <tr>
          <td>${s.id}</td>
          <td>${esc(s.first_name)} ${esc(s.last_name)}</td>
          <td>${esc(s.email)}</td>
          <td>${esc(s.birth_date || "-")}</td>
          <td><button class="danger" data-del-student="${s.id}">Delete</button></td>
        </tr>`).join("")
      : `<tr><td colspan="5">No students yet.</td></tr>`;

    const options = students.map((s) => `<option value="${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</option>`).join("");
    document.getElementById("e-student").innerHTML = options;
  }

  async function loadCourses() {
    const courses = await api.get("courses");
    document.getElementById("courses-body").innerHTML = courses.length
      ? courses.map((c) => `
        <tr>
          <td>${c.id}</td>
          <td>${esc(c.code)}</td>
          <td>${esc(c.title)}</td>
          <td>${c.credits}</td>
          <td><button class="danger" data-del-course="${c.id}">Delete</button></td>
        </tr>`).join("")
      : `<tr><td colspan="5">No courses yet.</td></tr>`;

    document.getElementById("e-course").innerHTML = courses
      .map((c) => `<option value="${c.id}">${esc(c.code)} - ${esc(c.title)}</option>`)
      .join("");
  }

  async function loadEnrollments() {
    const list = await api.get("enrollments");
    document.getElementById("enrollments-body").innerHTML = list.length
      ? list.map((e) => `
        <tr>
          <td>${e.id}</td>
          <td>${esc(e.student ? e.student.first_name + " " + e.student.last_name : e.student_id)}</td>
          <td>${esc(e.course ? e.course.code : e.course_id)}</td>
          <td>
            <select data-status="${e.id}">
              ${["active", "completed", "dropped"].map((s) =>
                `<option value="${s}" ${s === e.status ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </td>
          <td>${e.grade ?? "-"}</td>
          <td><button class="danger" data-del-enroll="${e.id}">Remove</button></td>
        </tr>`).join("")
      : `<tr><td colspan="6">No enrollments yet.</td></tr>`;
  }

  async function refreshAll() {
    await Promise.all([loadStudents(), loadCourses(), loadEnrollments()]);
  }

  function bindEvents() {
    document.getElementById("student-form").addEventListener("submit", (e) => {
      e.preventDefault();
      run(async () => {
        await api.post("students", {
          first_name: document.getElementById("s-first").value,
          last_name: document.getElementById("s-last").value,
          email: document.getElementById("s-email").value,
          birth_date: document.getElementById("s-birth").value || null,
        });
        e.target.reset();
        showAlert("Student added.", "success");
        await refreshAll();
      });
    });

    document.getElementById("course-form").addEventListener("submit", (e) => {
      e.preventDefault();
      run(async () => {
        await api.post("courses", {
          code: document.getElementById("c-code").value,
          title: document.getElementById("c-title").value,
          credits: Number(document.getElementById("c-credits").value),
        });
        e.target.reset();
        showAlert("Course added.", "success");
        await refreshAll();
      });
    });

    document.getElementById("enroll-form").addEventListener("submit", (e) => {
      e.preventDefault();
      run(async () => {
        await api.post("enrollments", {
          student_id: Number(document.getElementById("e-student").value),
          course_id: Number(document.getElementById("e-course").value),
        });
        showAlert("Enrolled successfully.", "success");
        await refreshAll();
      });
    });

    document.body.addEventListener("click", (e) => {
      const t = e.target;
      if (t.dataset.delStudent) {
        run(async () => { await api.del(`students/${t.dataset.delStudent}`); await refreshAll(); });
      } else if (t.dataset.delCourse) {
        run(async () => { await api.del(`courses/${t.dataset.delCourse}`); await refreshAll(); });
      } else if (t.dataset.delEnroll) {
        run(async () => { await api.del(`enrollments/${t.dataset.delEnroll}`); await refreshAll(); });
      }
    });

    document.body.addEventListener("change", (e) => {
      if (e.target.dataset.status) {
        run(async () => {
          await api.patch(`enrollments/${e.target.dataset.status}`, { status: e.target.value });
          showAlert("Status updated.", "success");
        });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    run(refreshAll);
  });
})();