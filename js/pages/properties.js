/**
 * Commander City Real Estate - Property Directory Page Logic (js/pages/properties.js)
 */
(function () {
  "use strict";

  async function init() {
    await ZBDB.ensureInitialized();
    updateHeaderForLoggedInUser();
    ZBUI.populateCityOptions(document.getElementById("d-city"), true);

    const params = new URLSearchParams(window.location.search);
    if (params.get("city")) document.getElementById("d-city").value = params.get("city");
    if (params.get("type")) document.getElementById("d-type").value = params.get("type");
    if (params.get("keyword")) document.getElementById("d-keyword").value = params.get("keyword");

    await fetchAndRender();

    document.getElementById("dir-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      fetchAndRender();
    });

    ["d-city", "d-type", "d-status", "d-min-beds", "d-sort"].forEach((id) => {
      document.getElementById(id).addEventListener("change", fetchAndRender);
    });

    let timer = null;
    ["d-keyword", "d-min-price", "d-max-price", "d-min-size"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(fetchAndRender, 200);
      });
    });

    document.getElementById("d-reset-btn").addEventListener("click", () => {
      document.getElementById("dir-search-form").reset();
      document.getElementById("d-city").value = "all";
      document.getElementById("d-type").value = "all";
      document.getElementById("d-status").value = "all";
      document.getElementById("d-min-beds").value = "all";
      document.getElementById("d-sort").value = "newest";
      fetchAndRender();
    });
  }

  function updateHeaderForLoggedInUser() {
    const session = ZBAuth.getSession();
    const container = document.getElementById("home-nav-actions");
    if (!session || !container) return;

    const dashUrl = ZBAuth.ROLE_HOME[session.role] || "index.html";
    container.innerHTML = `
      <span class="badge badge-blue">${ZBUI.esc(session.role.toUpperCase())}: ${ZBUI.esc(session.name)}</span>
      <a href="${dashUrl}" class="btn btn-primary">My Dashboard</a>
      <button type="button" class="btn btn-outline" onclick="ZBAuth.logout('properties.html')">Logout</button>
    `;
  }

  function buildQuery() {
    const qs = new URLSearchParams();
    const map = {
      keyword: document.getElementById("d-keyword").value.trim(),
      city: document.getElementById("d-city").value,
      type: document.getElementById("d-type").value,
      status: document.getElementById("d-status").value,
      minPrice: document.getElementById("d-min-price").value,
      maxPrice: document.getElementById("d-max-price").value,
      minSize: document.getElementById("d-min-size").value,
      minBeds: document.getElementById("d-min-beds").value,
      sort: document.getElementById("d-sort").value,
    };
    Object.entries(map).forEach(([k, v]) => {
      if (v && v !== "all") qs.set(k, v);
    });
    return qs.toString();
  }

  let activeController = null;

  async function fetchAndRender() {
    const grid = document.getElementById("dir-listings-grid");
    const countText = document.getElementById("dir-count-text");
    if (activeController) activeController.abort();
    activeController = new AbortController();
    try {
      const res = await fetch(`/api/properties?${buildQuery()}`, {
        credentials: "same-origin",
        signal: activeController.signal,
      });
      const data = await res.json();
      const list = Array.isArray(data.properties) ? data.properties : [];

      countText.textContent = `Showing ${data.count ?? list.length} of ${data.total ?? list.length} properties from database`;

      if (list.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1 / -1;">
            <h3>No properties matched your database search</h3>
            <p style="margin-top:6px;">Try resetting filters or broadening your price and area range.</p>
          </div>
        `;
        return;
      }

      grid.innerHTML = list
        .map((prop, idx) => {
          const fallback = ZBUI.getFallbackImage(prop.type);
          const photoCount = prop.photo_count || 0;
          return `
          <article class="card property-card" style="--stagger:${idx};">
            <div class="property-thumb" onclick="window.location.href='property.html?id=${encodeURIComponent(prop.id)}'">
              <img class="smooth-img" src="${ZBUI.esc(prop.cover_url || fallback)}" data-fallback="${ZBUI.esc(fallback)}" alt="${ZBUI.esc(prop.title)}" loading="lazy" decoding="async" />
              <span class="property-tag">${ZBUI.esc(prop.type)} &bull; ${ZBUI.esc(prop.status)}</span>
              <span class="property-photo-count">${photoCount} Photo${photoCount === 1 ? "" : "s"}</span>
            </div>
            <div class="card-body" style="display:flex;flex-direction:column;flex:1;">
              <div class="property-price">${ZBUI.formatShortPrice(prop.price)}</div>
              <h3 class="property-title">${ZBUI.esc(prop.title)}</h3>
              <div class="property-meta">
                <span><strong>City:</strong> ${ZBUI.esc(prop.city)}</span>
                <span><strong>Size:</strong> ${ZBUI.esc(ZBUI.formatSize(prop.size_sqft, prop.size_label))}</span>
                ${prop.bedrooms > 0 ? `<span><strong>Beds:</strong> ${prop.bedrooms}</span>` : ""}
              </div>
              <p style="font-size:0.86rem;color:var(--text-muted);margin-bottom:14px;">
                ${ZBUI.esc(prop.description)}
              </p>
              <div class="property-actions">
                <button type="button" class="btn btn-soft btn-sm" onclick="ZBUI.openPropertyGalleryModal('${ZBUI.esc(prop.id)}')">Quick Gallery</button>
                <a href="property.html?id=${encodeURIComponent(prop.id)}" class="btn btn-primary btn-sm">Details &amp; Book Visit</a>
              </div>
            </div>
          </article>`;
        })
        .join("");

      ZBUI.enhanceSmoothImages(grid);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      countText.textContent = "Could not load properties from database.";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
