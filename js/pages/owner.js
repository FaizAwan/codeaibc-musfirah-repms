/**
 * Commander City Real Estate - Owner Portal Logic (js/pages/owner.js)
 * Shows only the properties, inquiries and visits that belong to the logged-in owner.
 */
(function () {
  "use strict";

  let ownerId = "";

  async function init() {
    const session = await ZBAuth.requireRole("owner");
    if (!session) return;

    document.getElementById("owner-user-name").textContent = session.name;
    document.getElementById("owner-user-email").textContent = session.email;
    ownerId = session.owner_id || "";

    refresh();
  }

  function ownedProperties() {
    return ZBDB.getTable("properties").filter((p) => p.owner_id === ownerId);
  }

  function refresh() {
    const props = ownedProperties();
    const propIds = new Set(props.map((p) => p.id));
    const inquiries = ZBDB.getTable("inquiries").filter((i) => propIds.has(i.property_id));
    const visits = ZBDB.getTable("visits").filter((v) => propIds.has(v.property_id));

    document.getElementById("cnt-owner-properties").textContent = props.length;
    document.getElementById("cnt-owner-inquiries").textContent = inquiries.length;
    document.getElementById("cnt-owner-visits").textContent = visits.length;

    const totalValue = props.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
    document.getElementById("owner-stats-grid").innerHTML = `
      <div class="stat-card">
        <div class="stat-label">My Properties</div>
        <div class="stat-value">${props.length}</div>
        <div class="stat-note">${props.filter((p) => p.status === "Available").length} available</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Portfolio Value</div>
        <div class="stat-value" style="font-size:1.3rem;">${ZBUI.formatShortPrice(totalValue)}</div>
        <div class="stat-note">Combined listing value</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Inquiries</div>
        <div class="stat-value">${inquiries.length}</div>
        <div class="stat-note">${inquiries.filter((i) => i.status === "New").length} awaiting reply</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Site Visits</div>
        <div class="stat-value">${visits.length}</div>
        <div class="stat-note">${visits.filter((v) => v.status === "Scheduled").length} scheduled</div>
      </div>
    `;

    const propTbody = document.getElementById("owner-properties-tbody");
    propTbody.innerHTML = props.length
      ? props
          .map(
            (p) => `<tr>
              <td><strong>${ZBUI.esc(p.title)}</strong><div style="font-size:0.8rem;color:var(--text-muted);">${ZBUI.esc(p.address)}</div></td>
              <td>${ZBUI.esc(p.city)}</td>
              <td>${ZBUI.formatShortPrice(p.price)}</td>
              <td>${ZBUI.esc(ZBUI.formatSize(p.size_sqft, p.size_label))}</td>
              <td>${ZBUI.statusBadge(p.status)}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:26px;">No properties registered yet.</td></tr>`;

    const inqTbody = document.getElementById("owner-inquiries-tbody");
    inqTbody.innerHTML = inquiries.length
      ? inquiries
          .map((inq) => {
            const prop = ZBDB.findById("properties", inq.property_id);
            return `<tr>
              <td>${ZBUI.esc(prop ? prop.title : "Property")}</td>
              <td>${ZBUI.esc(inq.buyer_name)}</td>
              <td>${ZBUI.esc(inq.message)}${inq.reply ? `<div style="font-size:0.82rem;color:var(--blue-700);margin-top:4px;"><strong>Reply:</strong> ${ZBUI.esc(inq.reply)}</div>` : ""}</td>
              <td>${ZBUI.statusBadge(inq.status)}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:26px;">No inquiries yet.</td></tr>`;

    const visTbody = document.getElementById("owner-visits-tbody");
    visTbody.innerHTML = visits.length
      ? visits
          .map((v) => {
            const prop = ZBDB.findById("properties", v.property_id);
            return `<tr>
              <td>${ZBUI.esc(prop ? prop.title : "Property")}</td>
              <td>${ZBUI.esc(v.visitor_name)}</td>
              <td>${ZBUI.esc(v.visit_date)} at ${ZBUI.esc(v.visit_time)}</td>
              <td>${ZBUI.statusBadge(v.status)}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:26px;">No site visits scheduled.</td></tr>`;
  }

  window.switchOwnerTab = function (tabName) {
    document.querySelectorAll(".tab-view").forEach((el) => el.classList.add("hidden"));
    document.getElementById(`tab-${tabName}`).classList.remove("hidden");
    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
  };

  document.addEventListener("DOMContentLoaded", init);
})();
