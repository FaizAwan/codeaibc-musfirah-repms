/**
 * Commander City Real Estate - Buyer Portal Logic (js/pages/buyer.js)
 * Shows only the inquiries and site visits made by the logged-in buyer.
 */
(function () {
  "use strict";

  async function init() {
    const session = await ZBAuth.requireRole("buyer");
    if (!session) return;

    document.getElementById("buyer-user-name").textContent = session.name;
    document.getElementById("buyer-user-email").textContent = session.email;

    refresh(session);
  }

  function refresh(session) {
    const inquiries = ZBDB.getTable("inquiries").filter(
      (i) => i.buyer_id === session.id || (i.buyer_email && i.buyer_email === session.email)
    );
    const visits = ZBDB.getTable("visits").filter(
      (v) => v.buyer_id === session.id || (v.visitor_phone && v.visitor_phone === session.phone && session.phone)
    );

    document.getElementById("cnt-buyer-inquiries").textContent = inquiries.length;
    document.getElementById("cnt-buyer-visits").textContent = visits.length;

    document.getElementById("buyer-stats-grid").innerHTML = `
      <div class="stat-card">
        <div class="stat-label">My Inquiries</div>
        <div class="stat-value">${inquiries.length}</div>
        <div class="stat-note">${inquiries.filter((i) => i.reply).length} answered by agents</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Upcoming Visits</div>
        <div class="stat-value">${visits.filter((v) => v.status === "Scheduled").length}</div>
        <div class="stat-note">Scheduled inspections</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Completed Visits</div>
        <div class="stat-value">${visits.filter((v) => v.status === "Completed").length}</div>
        <div class="stat-note">Past inspections</div>
      </div>
    `;

    document.getElementById("buyer-inquiries-tbody").innerHTML = inquiries.length
      ? inquiries
          .map((inq) => {
            const prop = ZBDB.findById("properties", inq.property_id);
            return `<tr>
              <td><strong>${ZBUI.esc(prop ? prop.title : "Property")}</strong></td>
              <td>${ZBUI.esc(inq.message)}</td>
              <td>${inq.reply ? ZBUI.esc(inq.reply) : '<span style="color:var(--text-light);">Awaiting reply</span>'}</td>
              <td>${ZBUI.statusBadge(inq.status)}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:26px;">You have not sent any inquiries yet.</td></tr>`;

    document.getElementById("buyer-visits-tbody").innerHTML = visits.length
      ? visits
          .map((v) => {
            const prop = ZBDB.findById("properties", v.property_id);
            return `<tr>
              <td><strong>${ZBUI.esc(prop ? prop.title : "Property")}</strong></td>
              <td>${ZBUI.esc(v.visit_date)} at ${ZBUI.esc(v.visit_time)}</td>
              <td>${ZBUI.esc(v.notes || "-")}</td>
              <td>${ZBUI.statusBadge(v.status)}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:26px;">No site visits booked yet.</td></tr>`;
  }

  window.switchBuyerTab = function (tabName) {
    document.querySelectorAll(".tab-view").forEach((el) => el.classList.add("hidden"));
    document.getElementById(`tab-${tabName}`).classList.remove("hidden");
    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
  };

  document.addEventListener("DOMContentLoaded", init);
})();
