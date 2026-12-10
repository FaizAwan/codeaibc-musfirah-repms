/**
 * Commander City Real Estate - Agent Portal Logic (repms/static/js/pages/agent.js)
 * Strictly restricted to logged-in "agent" users; persists changes via Python API.
 */
(function () {
  "use strict";

  async function init() {
    const session = await ZBAuth.requireRole("agent");
    if (!session) return;

    document.getElementById("agent-user-name").textContent = session.name;
    document.getElementById("agent-user-email").textContent = session.email;

    bindForms();
    refreshAll();
  }

  function refreshAll() {
    updateSidebarCounts();
    ZBUI.populateCityOptions(document.getElementById("p-search-city"), true);
    populatePropertyFilterDropdown(document.getElementById("ph-search-prop"));
    renderDashboard();
    renderPropertiesTable();
    renderPhotosTable();
    renderOwnersTable();
    renderInquiriesTable();
    renderVisitsTable();
    renderConsultationsTable();
  }

  function updateSidebarCounts() {
    document.getElementById("cnt-properties").textContent = ZBDB.getTable("properties").length;
    document.getElementById("cnt-photos").textContent = ZBDB.getTable("photos").length;
    document.getElementById("cnt-owners").textContent = ZBDB.getTable("owners").length;
    document.getElementById("cnt-inquiries").textContent = ZBDB.getTable("inquiries").length;
    document.getElementById("cnt-visits").textContent = ZBDB.getTable("visits").length;
    const conCountEl = document.getElementById("cnt-consultations");
    if (conCountEl) conCountEl.textContent = ZBDB.getTable("consultations").length;
  }

  window.switchAgentTab = function (tabName) {
    document.querySelectorAll(".tab-view").forEach((el) => el.classList.add("hidden"));
    document.getElementById(`tab-${tabName}`).classList.remove("hidden");
    document.querySelectorAll(".sidebar-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
  };

  window.resetDemo = async function () {
    if (!confirm("Reset all tables back to the default demo records?")) return;
    try {
      await ZBDB.resetDemoDatabase();
      refreshAll();
      ZBUI.showToast("Demo data restored.");
    } catch (err) {
      alert(err.message || "Could not reset demo data.");
    }
  };

  function renderDashboard() {
    const props = ZBDB.getTable("properties");
    const photos = ZBDB.getTable("photos");
    const owners = ZBDB.getTable("owners");
    const inquiries = ZBDB.getTable("inquiries");
    const visits = ZBDB.getTable("visits");

    const availableCount = props.filter((p) => p.status === "Available").length;
    const totalValue = props.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
    const scheduledVisits = visits.filter((v) => v.status === "Scheduled").length;

    document.getElementById("agent-stats-grid").innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Total Properties</div>
        <div class="stat-value">${props.length}</div>
        <div class="stat-note">${availableCount} currently available</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Photos</div>
        <div class="stat-value">${photos.length}</div>
        <div class="stat-note">Across all listings</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Owners</div>
        <div class="stat-value">${owners.length}</div>
        <div class="stat-note">Registered property owners</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Inquiries</div>
        <div class="stat-value">${inquiries.length}</div>
        <div class="stat-note">${inquiries.filter((i) => i.status === "New").length} awaiting reply</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Site Visits</div>
        <div class="stat-value">${visits.length}</div>
        <div class="stat-note">${scheduledVisits} scheduled upcoming</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Portfolio Value</div>
        <div class="stat-value" style="font-size:1.3rem;">${ZBUI.formatShortPrice(totalValue)}</div>
        <div class="stat-note">Combined listing value</div>
      </div>
    `;

    const recentInqEl = document.getElementById("dash-recent-inquiries");
    recentInqEl.innerHTML =
      inquiries.slice(0, 4).length === 0
        ? `<p style="color:var(--text-muted);">No inquiries yet.</p>`
        : inquiries
            .slice(0, 4)
            .map((inq) => {
              const prop = ZBDB.findById("properties", inq.property_id);
              return `<div style="padding:10px 0;border-bottom:1px solid var(--border);">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${ZBUI.esc(inq.buyer_name)}</strong>
                  ${ZBUI.statusBadge(inq.status)}
                </div>
                <div style="font-size:0.83rem;color:var(--blue-700);">${ZBUI.esc(prop ? prop.title : "Property")}</div>
                <div style="font-size:0.85rem;color:var(--text-muted);">${ZBUI.esc(inq.message)}</div>
              </div>`;
            })
            .join("");

    const recentVisEl = document.getElementById("dash-recent-visits");
    recentVisEl.innerHTML =
      visits.slice(0, 4).length === 0
        ? `<p style="color:var(--text-muted);">No visits scheduled.</p>`
        : visits
            .slice(0, 4)
            .map((vis) => {
              const prop = ZBDB.findById("properties", vis.property_id);
              return `<div style="padding:10px 0;border-bottom:1px solid var(--border);">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong>${ZBUI.esc(vis.visitor_name)}</strong>
                  ${ZBUI.statusBadge(vis.status)}
                </div>
                <div style="font-size:0.83rem;color:var(--blue-700);">${ZBUI.esc(prop ? prop.title : "Property")}</div>
                <div style="font-size:0.85rem;color:var(--text-muted);">${ZBUI.esc(vis.visit_date)} at ${ZBUI.esc(vis.visit_time)}</div>
              </div>`;
            })
            .join("");
  }

  // ---------- PROPERTIES ----------
  window.resetPropFilters = function () {
    document.getElementById("p-search-kw").value = "";
    document.getElementById("p-search-city").value = "all";
    document.getElementById("p-search-min-price").value = "";
    document.getElementById("p-search-max-price").value = "";
    document.getElementById("p-search-min-size").value = "";
    document.getElementById("p-search-max-size").value = "";
    document.getElementById("p-search-status").value = "all";
    renderPropertiesTable();
  };

  window.renderPropertiesTable = function () {
    const all = ZBDB.getTable("properties");
    const filtered = ZBDB.filterProperties(all, {
      keyword: document.getElementById("p-search-kw").value,
      city: document.getElementById("p-search-city").value,
      minPrice: document.getElementById("p-search-min-price").value,
      maxPrice: document.getElementById("p-search-max-price").value,
      minSize: document.getElementById("p-search-min-size").value,
      maxSize: document.getElementById("p-search-max-size").value,
      status: document.getElementById("p-search-status").value,
    });

    document.getElementById("p-filter-count").textContent = `Showing ${filtered.length} of ${all.length} properties`;
    const tbody = document.getElementById("properties-tbody");

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:26px;">No properties match your search criteria.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((p) => {
        const owner = ZBDB.findById("owners", p.owner_id);
        const cover = ZBDB.getPropertyCoverUrl(p.id);
        const fallback = ZBUI.getFallbackImage(p.type);
        return `<tr>
          <td><img class="table-thumb" src="${ZBUI.esc(cover)}" data-fallback="${ZBUI.esc(fallback)}" alt="" loading="lazy" decoding="async" /></td>
          <td>
            <div style="font-weight:700;">${ZBUI.esc(p.title)}</div>
            <div style="font-size:0.8rem;color:var(--text-muted);">${ZBUI.esc(p.address)}</div>
          </td>
          <td>${ZBUI.esc(p.city)}</td>
          <td style="font-weight:700;color:var(--blue-800);">${ZBUI.formatShortPrice(p.price)}</td>
          <td>${ZBUI.esc(ZBUI.formatSize(p.size_sqft, p.size_label))}</td>
          <td>${ZBUI.esc(owner ? owner.name : "N/A")}</td>
          <td>${ZBUI.statusBadge(p.status)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-soft btn-sm" onclick="ZBUI.openPropertyGalleryModal('${ZBUI.esc(p.id)}')">View</button>
            <button class="btn btn-outline btn-sm" onclick="openPropertyModal('${ZBUI.esc(p.id)}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('properties', '${ZBUI.esc(p.id)}')">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
    ZBUI.enhanceSmoothImages(tbody);
  };

  window.openPropertyModal = function (id) {
    const owners = ZBDB.getTable("owners");
    const ownerSel = document.getElementById("mp-owner");
    ownerSel.innerHTML = owners.length
      ? owners
          .map((o) => `<option value="${ZBUI.esc(o.id)}">${ZBUI.esc(o.name)} (${ZBUI.esc(o.city)})</option>`)
          .join("")
      : `<option value="">No owners registered — add an owner first</option>`;

    if (id) {
      const p = ZBDB.findById("properties", id);
      if (!p) return;
      document.getElementById("mp-heading").textContent = "Edit Property";
      document.getElementById("mp-id").value = p.id;
      document.getElementById("mp-title").value = p.title;
      document.getElementById("mp-city").value = p.city;
      document.getElementById("mp-type").value = p.type;
      document.getElementById("mp-status").value = p.status;
      document.getElementById("mp-price").value = p.price;
      document.getElementById("mp-size-sqft").value = p.size_sqft;
      document.getElementById("mp-size-label").value = p.size_label || "";
      document.getElementById("mp-owner").value = p.owner_id;
      document.getElementById("mp-beds").value = p.bedrooms || 0;
      document.getElementById("mp-address").value = p.address;
      document.getElementById("mp-desc").value = p.description || "";
    } else {
      document.getElementById("mp-heading").textContent = "Add Property";
      document.getElementById("form-property").reset();
      document.getElementById("mp-id").value = "";
    }
    ZBUI.openModal("modal-property");
  };

  // ---------- PHOTOS ----------
  function populatePropertyFilterDropdown(selectEl, includeAll = true) {
    if (!selectEl) return;
    const props = ZBDB.getTable("properties");
    const cur = selectEl.value;
    selectEl.innerHTML = includeAll ? `<option value="all">All Properties</option>` : "";
    props.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.title} (${p.city})`;
      selectEl.appendChild(opt);
    });
    if (cur && Array.from(selectEl.options).some((opt) => opt.value === cur)) {
      selectEl.value = cur;
    } else if (includeAll) {
      selectEl.value = "all";
    }
  }

  window.renderPhotosTable = function () {
    const kw = (document.getElementById("ph-search-kw").value || "").trim().toLowerCase();
    const propFilter = document.getElementById("ph-search-prop").value || "all";

    const list = ZBDB.getTable("photos").filter((ph) => {
      if (propFilter !== "all" && ph.property_id !== propFilter) return false;
      if (kw) {
        const prop = ZBDB.findById("properties", ph.property_id);
        const text = `${ph.caption} ${prop ? prop.title : ""}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });

    const tbody = document.getElementById("photos-tbody");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No photos found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((ph) => {
        const prop = ZBDB.findById("properties", ph.property_id);
        const fallback = ZBUI.getFallbackImage(prop ? prop.type : "");
        return `<tr>
          <td><img class="table-thumb" src="${ZBUI.esc(ph.url)}" data-fallback="${ZBUI.esc(fallback)}" alt="" loading="lazy" decoding="async" /></td>
          <td>${ZBUI.esc(prop ? prop.title : "Deleted Property")}</td>
          <td>${ZBUI.esc(ph.caption || "-")}</td>
          <td>${ph.is_cover ? '<span class="badge badge-blue">Cover</span>' : "Gallery"}</td>
          <td>${ZBUI.esc(ph.created_at)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="openPhotoModal('${ZBUI.esc(ph.id)}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('photos', '${ZBUI.esc(ph.id)}')">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
    ZBUI.enhanceSmoothImages(tbody);
  };

  window.openPhotoModal = function (id) {
    populatePropertyFilterDropdown(document.getElementById("mph-prop"), false);
    document.getElementById("mph-file").value = "";

    if (id) {
      const ph = ZBDB.findById("photos", id);
      if (!ph) return;
      document.getElementById("mph-heading").textContent = "Edit Photo";
      document.getElementById("mph-id").value = ph.id;
      document.getElementById("mph-prop").value = ph.property_id;
      document.getElementById("mph-url").value = ph.url;
      document.getElementById("mph-caption").value = ph.caption || "";
      document.getElementById("mph-cover").checked = Boolean(ph.is_cover);
    } else {
      document.getElementById("mph-heading").textContent = "Add Photo";
      document.getElementById("form-photo").reset();
      document.getElementById("mph-id").value = "";
      document.getElementById("mph-url").value =
        "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80";
    }
    ZBUI.openModal("modal-photo");
  };

  // ---------- OWNERS ----------
  window.renderOwnersTable = function () {
    const kw = (document.getElementById("own-search-kw").value || "").trim().toLowerCase();
    const props = ZBDB.getTable("properties");
    const list = ZBDB.getTable("owners").filter((o) => {
      if (!kw) return true;
      return `${o.name} ${o.phone} ${o.email} ${o.city} ${o.address}`.toLowerCase().includes(kw);
    });

    const tbody = document.getElementById("owners-tbody");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No owners found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((o) => {
        const count = props.filter((p) => p.owner_id === o.id).length;
        return `<tr>
          <td><strong>${ZBUI.esc(o.name)}</strong></td>
          <td>${ZBUI.esc(o.phone)}</td>
          <td>${ZBUI.esc(o.email || "-")}</td>
          <td>${ZBUI.esc(o.city)}</td>
          <td><span class="badge badge-blue">${count} Propert${count === 1 ? "y" : "ies"}</span></td>
          <td style="white-space:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="openOwnerModal('${ZBUI.esc(o.id)}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('owners', '${ZBUI.esc(o.id)}')">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
  };

  window.openOwnerModal = function (id) {
    if (id) {
      const o = ZBDB.findById("owners", id);
      if (!o) return;
      document.getElementById("mo-heading").textContent = "Edit Owner";
      document.getElementById("mo-id").value = o.id;
      document.getElementById("mo-name").value = o.name;
      document.getElementById("mo-phone").value = o.phone;
      document.getElementById("mo-email").value = o.email || "";
      document.getElementById("mo-city").value = o.city || "";
      document.getElementById("mo-cnic").value = o.cnic || "";
      document.getElementById("mo-address").value = o.address || "";
    } else {
      document.getElementById("mo-heading").textContent = "Add Owner";
      document.getElementById("form-owner").reset();
      document.getElementById("mo-id").value = "";
    }
    ZBUI.openModal("modal-owner");
  };

  // ---------- INQUIRIES ----------
  window.renderInquiriesTable = function () {
    const kw = (document.getElementById("inq-search-kw").value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("inq-search-status").value || "all";

    const list = ZBDB.getTable("inquiries").filter((inq) => {
      if (statusFilter !== "all" && inq.status !== statusFilter) return false;
      if (kw) {
        const prop = ZBDB.findById("properties", inq.property_id);
        const text = `${inq.buyer_name} ${inq.buyer_email} ${inq.message} ${inq.reply} ${prop ? prop.title : ""}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });

    const tbody = document.getElementById("inquiries-tbody");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No inquiries found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((inq) => {
        const prop = ZBDB.findById("properties", inq.property_id);
        return `<tr>
          <td><strong>${ZBUI.esc(prop ? prop.title : "Property")}</strong></td>
          <td>
            <div>${ZBUI.esc(inq.buyer_name)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${ZBUI.esc(inq.buyer_phone || inq.buyer_email)}</div>
          </td>
          <td>
            <div style="font-size:0.88rem;">${ZBUI.esc(inq.message)}</div>
            ${inq.reply ? `<div style="font-size:0.82rem;color:var(--blue-700);margin-top:4px;"><strong>Reply:</strong> ${ZBUI.esc(inq.reply)}</div>` : ""}
          </td>
          <td>${ZBUI.statusBadge(inq.status)}</td>
          <td>${ZBUI.esc(inq.created_at)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="openInquiryModal('${ZBUI.esc(inq.id)}')">Edit / Reply</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('inquiries', '${ZBUI.esc(inq.id)}')">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
  };

  window.openInquiryModal = function (id) {
    populatePropertyFilterDropdown(document.getElementById("mi-prop"), false);
    if (id) {
      const inq = ZBDB.findById("inquiries", id);
      if (!inq) return;
      document.getElementById("mi-heading").textContent = "Edit / Reply Inquiry";
      document.getElementById("mi-id").value = inq.id;
      document.getElementById("mi-prop").value = inq.property_id;
      document.getElementById("mi-status").value = inq.status;
      document.getElementById("mi-name").value = inq.buyer_name;
      document.getElementById("mi-phone").value = inq.buyer_phone || "";
      document.getElementById("mi-email").value = inq.buyer_email || "";
      document.getElementById("mi-message").value = inq.message;
      document.getElementById("mi-reply").value = inq.reply || "";
    } else {
      document.getElementById("mi-heading").textContent = "Add Inquiry";
      document.getElementById("form-inquiry").reset();
      document.getElementById("mi-id").value = "";
    }
    ZBUI.openModal("modal-inquiry");
  };

  // ---------- SITE VISITS ----------
  window.renderVisitsTable = function () {
    const kw = (document.getElementById("vis-search-kw").value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("vis-search-status").value || "all";

    const list = ZBDB.getTable("visits").filter((v) => {
      if (statusFilter !== "all" && v.status !== statusFilter) return false;
      if (kw) {
        const prop = ZBDB.findById("properties", v.property_id);
        const text = `${v.visitor_name} ${v.visitor_phone} ${v.notes} ${prop ? prop.title : ""}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });

    const tbody = document.getElementById("visits-tbody");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No site visits found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((v) => {
        const prop = ZBDB.findById("properties", v.property_id);
        return `<tr>
          <td><strong>${ZBUI.esc(prop ? prop.title : "Property")}</strong></td>
          <td>
            <div>${ZBUI.esc(v.visitor_name)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${ZBUI.esc(v.visitor_phone)}</div>
          </td>
          <td>${ZBUI.esc(v.visit_date)} at ${ZBUI.esc(v.visit_time)}</td>
          <td>${ZBUI.esc(v.notes || "-")}</td>
          <td>${ZBUI.statusBadge(v.status)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="openVisitModal('${ZBUI.esc(v.id)}')">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('visits', '${ZBUI.esc(v.id)}')">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
  };

  window.openVisitModal = function (id) {
    populatePropertyFilterDropdown(document.getElementById("mv-prop"), false);
    if (id) {
      const v = ZBDB.findById("visits", id);
      if (!v) return;
      document.getElementById("mv-heading").textContent = "Edit Site Visit";
      document.getElementById("mv-id").value = v.id;
      document.getElementById("mv-prop").value = v.property_id;
      document.getElementById("mv-status").value = v.status;
      document.getElementById("mv-name").value = v.visitor_name;
      document.getElementById("mv-phone").value = v.visitor_phone;
      document.getElementById("mv-date").value = v.visit_date;
      document.getElementById("mv-time").value = v.visit_time;
      document.getElementById("mv-notes").value = v.notes || "";
    } else {
      document.getElementById("mv-heading").textContent = "Schedule Site Visit";
      document.getElementById("form-visit").reset();
      document.getElementById("mv-id").value = "";
      document.getElementById("mv-date").value = ZBDB.todayISO();
      document.getElementById("mv-time").value = "14:00";
    }
    ZBUI.openModal("modal-visit");
  };

  // ---------- CONSULTATIONS ----------
  window.renderConsultationsTable = function () {
    const tbody = document.getElementById("consultations-tbody");
    if (!tbody) return;
    const list = ZBDB.getTable("consultations");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No consultation requests yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (c) => `<tr>
          <td>
            <strong>${ZBUI.esc(c.full_name)}</strong>
            <div style="font-size:0.78rem;color:var(--text-muted);">${ZBUI.esc(c.phone)} ${c.email ? "&bull; " + ZBUI.esc(c.email) : ""}</div>
          </td>
          <td>
            <div>${ZBUI.esc(c.service_type)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);">${ZBUI.esc(c.city)}</div>
          </td>
          <td style="font-size:0.86rem;">${ZBUI.esc(c.message)}</td>
          <td>${ZBUI.statusBadge(c.status)}</td>
          <td>${ZBUI.esc(c.created_at)}</td>
          <td style="white-space:nowrap;">
            <button class="btn btn-outline btn-sm" onclick="markConsultationDone('${ZBUI.esc(c.id)}')">Mark Closed</button>
            <button class="btn btn-danger btn-sm" onclick="deleteItem('consultations', '${ZBUI.esc(c.id)}')">Delete</button>
          </td>
        </tr>`
      )
      .join("");
  };

  window.markConsultationDone = async function (id) {
    try {
      await ZBDB.updateRow("consultations", id, { status: "Closed" });
      refreshAll();
      ZBUI.showToast("Consultation marked closed.");
    } catch (err) {
      alert(err.message || "Could not update consultation.");
    }
  };

  // ---------- DELETE HELPER ----------
  window.deleteItem = async function (table, id) {
    if (!confirm("Are you sure you want to delete this record?")) return;
    try {
      await ZBDB.deleteRow(table, id);
      refreshAll();
      ZBUI.showToast("Record deleted.");
    } catch (err) {
      alert(err.message || "Could not delete record.");
    }
  };

  // ---------- FORM SUBMIT HANDLERS ----------
  function bindForms() {
    document.getElementById("form-property").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("mp-id").value;
      const payload = {
        title: document.getElementById("mp-title").value.trim(),
        city: document.getElementById("mp-city").value.trim(),
        type: document.getElementById("mp-type").value,
        status: document.getElementById("mp-status").value,
        price: Number(document.getElementById("mp-price").value) || 0,
        size_sqft: Number(document.getElementById("mp-size-sqft").value) || 0,
        size_label: document.getElementById("mp-size-label").value.trim(),
        owner_id: document.getElementById("mp-owner").value,
        bedrooms: Number(document.getElementById("mp-beds").value) || 0,
        address: document.getElementById("mp-address").value.trim(),
        description: document.getElementById("mp-desc").value.trim(),
      };
      try {
        if (id) {
          await ZBDB.updateRow("properties", id, payload);
          ZBUI.showToast("Property updated.");
        } else {
          await ZBDB.insertRow("properties", "prop", payload);
          ZBUI.showToast("Property added.");
        }
        ZBUI.closeModal("modal-property");
        refreshAll();
      } catch (err) {
        alert(err.message || "Could not save property.");
      }
    });

    document.getElementById("mph-file").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await ZBUI.readImageFileAsDataURL(file);
        document.getElementById("mph-url").value = dataUrl;
        ZBUI.showToast("Image loaded from computer.");
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("form-photo").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("mph-id").value;
      const propId = document.getElementById("mph-prop").value;
      const isCover = document.getElementById("mph-cover").checked;
      const url = document.getElementById("mph-url").value.trim();

      if (!url) {
        alert("Please provide an image URL or upload an image file.");
        return;
      }

      const payload = {
        property_id: propId,
        url,
        caption: document.getElementById("mph-caption").value.trim(),
        is_cover: isCover,
      };

      try {
        if (id) {
          await ZBDB.updateRow("photos", id, payload);
          ZBUI.showToast("Photo updated.");
        } else {
          await ZBDB.insertRow("photos", "ph", payload);
          ZBUI.showToast("Photo added.");
        }
        ZBUI.closeModal("modal-photo");
        refreshAll();
      } catch (err) {
        alert(err.message || "Could not save photo.");
      }
    });

    document.getElementById("form-owner").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("mo-id").value;
      const payload = {
        name: document.getElementById("mo-name").value.trim(),
        phone: document.getElementById("mo-phone").value.trim(),
        email: document.getElementById("mo-email").value.trim(),
        city: document.getElementById("mo-city").value.trim(),
        cnic: document.getElementById("mo-cnic").value.trim(),
        address: document.getElementById("mo-address").value.trim(),
      };
      try {
        if (id) {
          await ZBDB.updateRow("owners", id, payload);
          ZBUI.showToast("Owner updated.");
        } else {
          await ZBDB.insertRow("owners", "own", payload);
          ZBUI.showToast("Owner added.");
        }
        ZBUI.closeModal("modal-owner");
        refreshAll();
      } catch (err) {
        alert(err.message || "Could not save owner.");
      }
    });

    document.getElementById("form-inquiry").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("mi-id").value;
      const payload = {
        property_id: document.getElementById("mi-prop").value,
        status: document.getElementById("mi-status").value,
        buyer_name: document.getElementById("mi-name").value.trim(),
        buyer_phone: document.getElementById("mi-phone").value.trim(),
        buyer_email: document.getElementById("mi-email").value.trim(),
        message: document.getElementById("mi-message").value.trim(),
        reply: document.getElementById("mi-reply").value.trim(),
      };
      try {
        if (id) {
          await ZBDB.updateRow("inquiries", id, payload);
          ZBUI.showToast("Inquiry updated.");
        } else {
          await ZBDB.insertRow("inquiries", "inq", Object.assign({ buyer_id: "" }, payload));
          ZBUI.showToast("Inquiry added.");
        }
        ZBUI.closeModal("modal-inquiry");
        refreshAll();
      } catch (err) {
        alert(err.message || "Could not save inquiry.");
      }
    });

    document.getElementById("form-visit").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("mv-id").value;
      const payload = {
        property_id: document.getElementById("mv-prop").value,
        status: document.getElementById("mv-status").value,
        visitor_name: document.getElementById("mv-name").value.trim(),
        visitor_phone: document.getElementById("mv-phone").value.trim(),
        visit_date: document.getElementById("mv-date").value,
        visit_time: document.getElementById("mv-time").value,
        notes: document.getElementById("mv-notes").value.trim(),
      };
      try {
        if (id) {
          await ZBDB.updateRow("visits", id, payload);
          ZBUI.showToast("Site visit updated.");
        } else {
          await ZBDB.insertRow("visits", "vis", Object.assign({ buyer_id: "" }, payload));
          ZBUI.showToast("Site visit scheduled.");
        }
        ZBUI.closeModal("modal-visit");
        refreshAll();
      } catch (err) {
        alert(err.message || "Could not save site visit.");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
