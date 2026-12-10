/**
 * Commander City Real Estate - Printable Portfolio Report Logic (js/pages/report.js)
 */
(function () {
  "use strict";

  async function init() {
    await ZBDB.ensureInitialized();
    updateHeaderForLoggedInUser();
    await loadReport();
  }

  function updateHeaderForLoggedInUser() {
    const session = ZBAuth.getSession();
    const container = document.getElementById("home-nav-actions");
    if (!session || !container) return;

    const dashUrl = ZBAuth.ROLE_HOME[session.role] || "index.html";
    container.innerHTML = `
      <span class="badge badge-blue">${ZBUI.esc(session.role.toUpperCase())}: ${ZBUI.esc(session.name)}</span>
      <a href="${dashUrl}" class="btn btn-primary">My Dashboard</a>
      <button type="button" class="btn btn-outline" onclick="ZBAuth.logout('report.html')">Logout</button>
    `;
  }

  async function loadReport() {
    const root = document.getElementById("report-root");
    try {
      const res = await fetch("/api/report", { credentials: "same-origin" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        root.innerHTML = `<div class="empty-state">Could not generate report.</div>`;
        return;
      }

      const s = data.summary || {};
      const scopeLabels = {
        agent: "Executive Agency Report (All Registries)",
        owner: "Owner Portfolio Valuation Report",
        buyer: "Buyer Activity & Portfolio Summary",
        public: "Public Portfolio Valuation Summary",
      };

      const totalVal = Number(s.total_value) || 0;
      const totalSqft = Number(s.total_sqft) || 0;
      const byCity = Array.isArray(data.by_city) ? data.by_city : [];
      const byType = Array.isArray(data.by_type) ? data.by_type : [];
      const props = Array.isArray(data.properties) ? data.properties : [];
      const inquiries = Array.isArray(data.inquiries) ? data.inquiries : [];
      const visits = Array.isArray(data.visits) ? data.visits : [];
      const consultations = Array.isArray(data.consultations) ? data.consultations : [];

      root.innerHTML = `
        <div class="report-header">
          <div style="display:flex;align-items:center;gap:14px;">
            <img src="assets/images/commander-city-mark.svg" alt="Crest" style="width:48px;height:52px;" />
            <div>
              <span class="section-eyebrow">Premium Property Real Estate &middot; REPMS</span>
              <h1 style="font-family:var(--font-editorial);font-size:1.7rem;">${ZBUI.esc(scopeLabels[data.scope] || "Portfolio Report")}</h1>
              ${data.session ? `<div style="font-size:0.86rem;color:var(--text-muted);">Prepared for: <strong>${ZBUI.esc(data.session.name)}</strong> (${ZBUI.esc(data.session.email)})</div>` : ""}
            </div>
          </div>
          <div style="text-align:right;font-size:0.86rem;color:var(--text-muted);">
            <div><strong>Generated:</strong> ${ZBUI.esc(data.generated_at)}</div>
            <div><strong>Source:</strong> SQLite Live Database</div>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Properties</div>
            <div class="stat-value">${Number(s.total_properties) || 0}</div>
            <div class="stat-note">${Number(s.available_count) || 0} Available &bull; ${Number(s.sold_count) || 0} Sold</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Total Valuation</div>
            <div class="stat-value" style="font-size:1.3rem;">${ZBUI.formatShortPrice(totalVal)}</div>
            <div class="stat-note">PKR ${totalVal.toLocaleString("en-PK")}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Combined Area</div>
            <div class="stat-value" style="font-size:1.45rem;">${totalSqft.toLocaleString()}</div>
            <div class="stat-note">Total Sq. Ft.</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Cities Covered</div>
            <div class="stat-value">${byCity.length}</div>
            <div class="stat-note">Active regional markets</div>
          </div>
        </div>

        <div class="form-grid-2 report-section">
          <div>
            <h2>Valuation by City</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>City</th><th>Listings</th><th>Area (Sq. Ft.)</th><th>Total Valuation</th></tr>
                </thead>
                <tbody>
                  ${
                    byCity.length
                      ? byCity
                          .map(
                            (c) => `<tr>
                            <td><strong>${ZBUI.esc(c.city)}</strong></td>
                            <td>${c.count}</td>
                            <td>${Number(c.total_sqft || 0).toLocaleString()}</td>
                            <td>${ZBUI.formatShortPrice(c.total_value)}</td>
                          </tr>`
                          )
                          .join("")
                      : `<tr><td colspan="4">No city records.</td></tr>`
                  }
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2>Breakdown by Property Type</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Type</th><th>Count</th><th>Total Valuation</th></tr>
                </thead>
                <tbody>
                  ${
                    byType.length
                      ? byType
                          .map(
                            (t) => `<tr>
                            <td><strong>${ZBUI.esc(t.type)}</strong></td>
                            <td>${t.count}</td>
                            <td>${ZBUI.formatShortPrice(t.total_value)}</td>
                          </tr>`
                          )
                          .join("")
                      : `<tr><td colspan="3">No type records.</td></tr>`
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="report-section">
          <h2>Properties Schedule (${props.length})</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Title</th><th>City</th><th>Type</th><th>Area</th><th>Owner</th><th>Valuation</th><th>Status</th></tr>
              </thead>
              <tbody>
                ${
                  props.length
                    ? props
                        .map(
                          (p) => `<tr>
                          <td><strong>${ZBUI.esc(p.title)}</strong></td>
                          <td>${ZBUI.esc(p.city)}</td>
                          <td>${ZBUI.esc(p.type)}</td>
                          <td>${ZBUI.esc(ZBUI.formatSize(p.size_sqft, p.size_label))}</td>
                          <td>${ZBUI.esc(p.owner_name || "N/A")}</td>
                          <td>${ZBUI.formatShortPrice(p.price)}</td>
                          <td>${ZBUI.statusBadge(p.status)}</td>
                        </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="7">No properties in scope.</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        ${
          inquiries.length > 0
            ? `<div class="report-section">
                <h2>Inquiries Log (${inquiries.length})</h2>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Property</th><th>Buyer</th><th>Message</th><th>Status</th><th>Date</th></tr></thead>
                    <tbody>
                      ${inquiries
                        .map(
                          (i) => `<tr>
                          <td>${ZBUI.esc(i.property_title || "Property")}</td>
                          <td>${ZBUI.esc(i.buyer_name)}</td>
                          <td>${ZBUI.esc(i.message)}</td>
                          <td>${ZBUI.statusBadge(i.status)}</td>
                          <td>${ZBUI.esc(i.created_at)}</td>
                        </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ""
        }

        ${
          visits.length > 0
            ? `<div class="report-section">
                <h2>Site Visits Schedule (${visits.length})</h2>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Property</th><th>Visitor</th><th>Date &amp; Time</th><th>Status</th></tr></thead>
                    <tbody>
                      ${visits
                        .map(
                          (v) => `<tr>
                          <td>${ZBUI.esc(v.property_title || "Property")}</td>
                          <td>${ZBUI.esc(v.visitor_name)} (${ZBUI.esc(v.visitor_phone)})</td>
                          <td>${ZBUI.esc(v.visit_date)} at ${ZBUI.esc(v.visit_time)}</td>
                          <td>${ZBUI.statusBadge(v.status)}</td>
                        </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ""
        }

        ${
          consultations.length > 0
            ? `<div class="report-section">
                <h2>Valuation &amp; Advisory Requests (${consultations.length})</h2>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Client</th><th>City</th><th>Service</th><th>Request</th><th>Status</th></tr></thead>
                    <tbody>
                      ${consultations
                        .map(
                          (c) => `<tr>
                          <td><strong>${ZBUI.esc(c.full_name)}</strong><div style="font-size:0.78rem;color:var(--text-muted);">${ZBUI.esc(c.phone)}</div></td>
                          <td>${ZBUI.esc(c.city)}</td>
                          <td>${ZBUI.esc(c.service_type)}</td>
                          <td>${ZBUI.esc(c.message)}</td>
                          <td>${ZBUI.statusBadge(c.status)}</td>
                        </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ""
        }
      `;
    } catch (_err) {
      root.innerHTML = `<div class="empty-state">Network error while generating report.</div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
