/**
 * Commander City Real Estate - Contact & Valuation Page Logic (js/pages/contact.js)
 */
(function () {
  "use strict";

  async function init() {
    await ZBDB.ensureInitialized();
    updateHeaderForLoggedInUser();
    ZBUI.populateCityOptions(document.getElementById("c-city"), false);

    const session = ZBAuth.getSession();
    if (session) {
      document.getElementById("c-name").value = session.name || "";
      document.getElementById("c-phone").value = session.phone || "";
      document.getElementById("c-email").value = session.email || "";
    }

    await loadDirectory();
    bindForm();
  }

  function updateHeaderForLoggedInUser() {
    const session = ZBAuth.getSession();
    const container = document.getElementById("home-nav-actions");
    if (!session || !container) return;

    const dashUrl = ZBAuth.ROLE_HOME[session.role] || "index.html";
    container.innerHTML = `
      <span class="badge badge-blue">${ZBUI.esc(session.role.toUpperCase())}: ${ZBUI.esc(session.name)}</span>
      <a href="${dashUrl}" class="btn btn-primary">My Dashboard</a>
      <button type="button" class="btn btn-outline" onclick="ZBAuth.logout('contact.html')">Logout</button>
    `;
  }

  async function loadDirectory() {
    try {
      const res = await fetch("/api/directory", { credentials: "same-origin" });
      const data = await res.json();
      const agents = Array.isArray(data.agents) ? data.agents : [];
      const cityStats = Array.isArray(data.city_stats) ? data.city_stats : [];

      const advEl = document.getElementById("advisors-list");
      advEl.innerHTML = agents.length
        ? agents
            .map(
              (a) => `
              <div style="padding:12px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <div>
                  <strong>${ZBUI.esc(a.name)}</strong>
                  <div style="font-size:0.83rem;color:var(--text-muted);">${ZBUI.esc(a.email)}</div>
                </div>
                <span class="badge badge-blue">${ZBUI.esc(a.phone || "On Request")}</span>
              </div>`
            )
            .join("")
        : `<p style="color:var(--text-muted);">No agents registered.</p>`;

      const cityTbody = document.getElementById("city-coverage-tbody");
      cityTbody.innerHTML = cityStats.length
        ? cityStats
            .map(
              (c) => `
              <tr>
                <td><strong>${ZBUI.esc(c.city)}</strong></td>
                <td>${Number(c.available_listings) || 0} / ${Number(c.total_listings) || 0}</td>
                <td>${ZBUI.formatShortPrice(c.total_value)}</td>
                <td><a href="properties.html?city=${encodeURIComponent(c.city)}" class="btn btn-soft btn-sm">Explore</a></td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="4">No city listings yet.</td></tr>`;
    } catch (_err) {
      document.getElementById("advisors-list").textContent = "Unable to load directory.";
    }
  }

  function bindForm() {
    document.getElementById("consultation-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("c-submit-btn");
      const alertEl = document.getElementById("con-alert");
      btn.disabled = true;
      try {
        const res = await fetch("/api/consultations", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: document.getElementById("c-name").value.trim(),
            phone: document.getElementById("c-phone").value.trim(),
            email: document.getElementById("c-email").value.trim(),
            city: document.getElementById("c-city").value,
            service_type: document.getElementById("c-service").value,
            message: document.getElementById("c-message").value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          alertEl.className = "alert alert-danger";
          alertEl.textContent = data.error || "Could not submit consultation request.";
        } else {
          alertEl.className = "alert alert-success";
          alertEl.textContent = `Request saved to database (Ref: ${data.consultation.id}). Our advisor will contact you soon.`;
          document.getElementById("c-message").value = "";
          ZBUI.showToast("Consultation request saved.");
        }
      } catch (_err) {
        alertEl.className = "alert alert-danger";
        alertEl.textContent = "Network error while saving request.";
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
