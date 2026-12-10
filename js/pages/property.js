/**
 * Commander City Real Estate - Property Detail Page Logic (js/pages/property.js)
 */
(function () {
  "use strict";

  let currentPropertyId = "";

  async function init() {
    await ZBDB.ensureInitialized();
    updateHeaderForLoggedInUser();
    prefillUserFields();

    const params = new URLSearchParams(window.location.search);
    currentPropertyId = params.get("id") || "";

    if (!currentPropertyId) {
      renderNotFound("No property ID was specified.");
      return;
    }

    await loadProperty(currentPropertyId);
    bindForms();
  }

  function updateHeaderForLoggedInUser() {
    const session = ZBAuth.getSession();
    const container = document.getElementById("home-nav-actions");
    if (!session || !container) return;

    const dashUrl = ZBAuth.ROLE_HOME[session.role] || "index.html";
    container.innerHTML = `
      <span class="badge badge-blue">${ZBUI.esc(session.role.toUpperCase())}: ${ZBUI.esc(session.name)}</span>
      <a href="${dashUrl}" class="btn btn-primary">My Dashboard</a>
      <button type="button" class="btn btn-outline" onclick="ZBAuth.logout('property.html?id=${encodeURIComponent(currentPropertyId)}')">Logout</button>
    `;
  }

  function prefillUserFields() {
    const session = ZBAuth.getSession();
    document.getElementById("dv-date").value = ZBDB.todayISO();
    if (!session) return;
    document.getElementById("di-name").value = session.name || "";
    document.getElementById("di-phone").value = session.phone || "";
    document.getElementById("di-email").value = session.email || "";
    document.getElementById("dv-name").value = session.name || "";
    document.getElementById("dv-phone").value = session.phone || "";
  }

  function renderNotFound(msg) {
    document.getElementById("property-detail-root").innerHTML = `
      <div class="empty-state">
        <h3>Property Not Found</h3>
        <p style="margin:8px 0 16px;">${ZBUI.esc(msg)}</p>
        <a href="properties.html" class="btn btn-primary">Browse Property Directory</a>
      </div>
    `;
  }

  async function loadProperty(propId) {
    try {
      const res = await fetch(`/api/properties/${encodeURIComponent(propId)}`, { credentials: "same-origin" });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.property) {
        renderNotFound(data.error || "This property may have been removed.");
        return;
      }

      const prop = data.property;
      const photos = Array.isArray(data.photos) ? data.photos : [];
      const owner = data.owner;
      const fallbackUrl = ZBUI.getFallbackImage(prop.type);

      document.title = `${prop.title} | Premium Property Real Estate`;
      document.getElementById("detail-breadcrumb").textContent = prop.title;

      const firstPhoto = photos[0];
      const galleryHtml =
        photos.length > 0
          ? `
            <div class="gallery-stage">
              <img id="detail-hero-img" src="${ZBUI.esc(firstPhoto.url)}" data-fallback="${ZBUI.esc(fallbackUrl)}" alt="${ZBUI.esc(firstPhoto.caption || prop.title)}" decoding="async" />
              <div class="gallery-stage-caption">
                <span id="detail-hero-caption">${ZBUI.esc(firstPhoto.caption || prop.title)}</span>
                <span id="detail-hero-badge">${firstPhoto.is_cover ? '<span class="badge badge-blue">Cover Photo</span>' : ""}</span>
              </div>
            </div>
            ${
              photos.length > 1
                ? `<div class="gallery-thumbs">
                    ${photos
                      .map(
                        (ph, idx) => `
                      <button type="button" class="gallery-thumb-btn ${idx === 0 ? "active" : ""}" data-idx="${idx}">
                        <img src="${ZBUI.esc(ph.url)}" data-fallback="${ZBUI.esc(fallbackUrl)}" alt="${ZBUI.esc(ph.caption || prop.title)}" loading="lazy" />
                      </button>`
                      )
                      .join("")}
                  </div>`
                : ""
            }
          `
          : `<div class="gallery-stage"><img src="${ZBUI.esc(fallbackUrl)}" alt="${ZBUI.esc(prop.title)}" /></div>`;

      const root = document.getElementById("property-detail-root");
      root.innerHTML = `
        <div class="card card-body" style="padding:28px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:14px;margin-bottom:18px;">
            <div>
              <span class="section-eyebrow">${ZBUI.esc(prop.type)} &bull; ${ZBUI.esc(prop.city)}</span>
              <h1 style="font-family:var(--font-editorial);font-size:2rem;margin-bottom:6px;">${ZBUI.esc(prop.title)}</h1>
              <p style="color:var(--text-muted);font-size:0.95rem;">${ZBUI.esc(prop.address)}</p>
            </div>
            <div style="text-align:right;">
              <div class="property-price" style="font-size:1.45rem;">${ZBUI.formatPrice(prop.price)}</div>
              <div>${ZBUI.statusBadge(prop.status)}</div>
            </div>
          </div>

          ${galleryHtml}

          <div class="stats-grid" style="margin-top:22px;">
            <div class="stat-card">
              <div class="stat-label">Total Area</div>
              <div class="stat-value" style="font-size:1.25rem;">${ZBUI.esc(ZBUI.formatSize(prop.size_sqft, prop.size_label))}</div>
              <div class="stat-note">Verified measurement</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Property Type</div>
              <div class="stat-value" style="font-size:1.25rem;">${ZBUI.esc(prop.type)}</div>
              <div class="stat-note">${prop.bedrooms > 0 ? `${prop.bedrooms} Bedrooms` : "Commercial / Land Parcel"}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Registered Owner</div>
              <div class="stat-value" style="font-size:1.15rem;">${ZBUI.esc(owner ? owner.name : "Agency Managed")}</div>
              <div class="stat-note">${ZBUI.esc(owner ? owner.phone : "")}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Client Interest</div>
              <div class="stat-value" style="font-size:1.25rem;">${data.inquiry_count} / ${data.visit_count}</div>
              <div class="stat-note">Inquiries / Scheduled Visits</div>
            </div>
          </div>

          <div style="margin-top:8px;">
            <h3 style="margin-bottom:8px;font-size:1.05rem;">Architectural Overview</h3>
            <p style="color:var(--text-dark);font-size:0.97rem;line-height:1.7;">${ZBUI.esc(prop.description)}</p>
          </div>
        </div>
      `;

      ZBUI.enhanceSmoothImages(root);
      bindGalleryThumbs(root, photos, prop.title);
      document.getElementById("property-forms-section").classList.remove("hidden");

      const related = Array.isArray(data.related) ? data.related : [];
      if (related.length > 0) {
        const relSection = document.getElementById("related-section");
        const relGrid = document.getElementById("related-grid");
        relSection.classList.remove("hidden");
        relGrid.innerHTML = related
          .map((item, idx) => {
            const fb = ZBUI.getFallbackImage(item.type);
            return `
            <article class="card property-card" style="--stagger:${idx};" onclick="window.location.href='property.html?id=${encodeURIComponent(item.id)}'">
              <div class="property-thumb">
                <img class="smooth-img" src="${ZBUI.esc(item.cover_url || fb)}" data-fallback="${ZBUI.esc(fb)}" alt="${ZBUI.esc(item.title)}" loading="lazy" />
                <span class="property-tag">${ZBUI.esc(item.type)} &bull; ${ZBUI.esc(item.status)}</span>
              </div>
              <div class="card-body">
                <div class="property-price">${ZBUI.formatShortPrice(item.price)}</div>
                <h3 class="property-title">${ZBUI.esc(item.title)}</h3>
                <div class="property-meta">
                  <span><strong>City:</strong> ${ZBUI.esc(item.city)}</span>
                  <span><strong>Size:</strong> ${ZBUI.esc(ZBUI.formatSize(item.size_sqft, item.size_label))}</span>
                </div>
              </div>
            </article>`;
          })
          .join("");
        ZBUI.enhanceSmoothImages(relGrid);
      }
    } catch (_err) {
      renderNotFound("Unable to connect to the database.");
    }
  }

  function bindGalleryThumbs(root, photos, title) {
    const heroImg = root.querySelector("#detail-hero-img");
    const heroCap = root.querySelector("#detail-hero-caption");
    const heroBadge = root.querySelector("#detail-hero-badge");
    root.querySelectorAll(".gallery-thumb-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ph = photos[Number(btn.dataset.idx)];
        if (!ph || !heroImg) return;
        root.querySelectorAll(".gallery-thumb-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        heroImg.style.opacity = "0";
        setTimeout(() => {
          heroImg.src = ph.url;
          heroImg.alt = ph.caption || title;
          if (heroCap) heroCap.textContent = ph.caption || title;
          if (heroBadge) heroBadge.innerHTML = ph.is_cover ? '<span class="badge badge-blue">Cover Photo</span>' : "";
          heroImg.style.opacity = "1";
        }, 140);
      });
    });
  }

  function showAlert(id, message, isSuccess) {
    const el = document.getElementById(id);
    el.className = `alert ${isSuccess ? "alert-success" : "alert-danger"}`;
    el.textContent = message;
  }

  function bindForms() {
    document.getElementById("detail-inquiry-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("di-submit-btn");
      btn.disabled = true;
      try {
        const res = await fetch("/api/inquiries", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            property_id: currentPropertyId,
            buyer_name: document.getElementById("di-name").value.trim(),
            buyer_phone: document.getElementById("di-phone").value.trim(),
            buyer_email: document.getElementById("di-email").value.trim(),
            message: document.getElementById("di-message").value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          showAlert("inq-alert", data.error || "Could not submit inquiry.", false);
        } else {
          showAlert("inq-alert", "Inquiry saved to database! Our agent team will respond shortly.", true);
          document.getElementById("di-message").value = "";
          ZBUI.showToast("Inquiry submitted.");
          loadProperty(currentPropertyId);
        }
      } catch (_err) {
        showAlert("inq-alert", "Network error while submitting inquiry.", false);
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById("detail-visit-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("dv-submit-btn");
      btn.disabled = true;
      try {
        const res = await fetch("/api/visits", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            property_id: currentPropertyId,
            visitor_name: document.getElementById("dv-name").value.trim(),
            visitor_phone: document.getElementById("dv-phone").value.trim(),
            visit_date: document.getElementById("dv-date").value,
            visit_time: document.getElementById("dv-time").value,
            notes: document.getElementById("dv-notes").value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          showAlert("vis-alert", data.error || "Could not schedule visit.", false);
        } else {
          showAlert("vis-alert", "Site visit scheduled and recorded in the database!", true);
          document.getElementById("dv-notes").value = "";
          ZBUI.showToast("Site visit booked.");
          loadProperty(currentPropertyId);
        }
      } catch (_err) {
        showAlert("vis-alert", "Network error while booking site visit.", false);
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
