/**
 * Commander City Real Estate - Front Home Page Logic (js/pages/home.js)
 */
(function () {
  "use strict";

  async function init() {
    try {
      await ZBDB.ensureInitialized();
    } catch (_err) {
      const countText = document.getElementById("listings-count-text");
      if (countText) countText.textContent = "Unable to connect to the property database.";
      return;
    }
    updateHeaderForLoggedInUser();

    const citySelect = document.getElementById("f-city");
    ZBUI.populateCityOptions(citySelect, true);

    renderFilteredListings();

    document.getElementById("home-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      renderFilteredListings();
      document.getElementById("listings-section").scrollIntoView({ behavior: "smooth" });
    });

    ["f-city", "f-type"].forEach((id) => {
      document.getElementById(id).addEventListener("change", renderFilteredListings);
    });

    let filterTimer = null;
    ["f-keyword", "f-min-price", "f-max-price", "f-min-size", "f-max-size"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        clearTimeout(filterTimer);
        filterTimer = setTimeout(renderFilteredListings, 180);
      });
    });

    document.getElementById("f-reset-btn").addEventListener("click", () => {
      document.getElementById("home-search-form").reset();
      document.getElementById("f-city").value = "all";
      document.getElementById("f-type").value = "all";
      renderFilteredListings();
    });

    // One delegated listener handles clicks on any card, so re-rendering is safe.
    document.getElementById("home-listings-grid").addEventListener("click", handleGridClick);
    document.getElementById("home-listings-grid").addEventListener("keydown", handleGridKeydown);
  }

  /**
   * Opens the property details modal when a card is clicked.
   * Clicks on inner links or buttons are left alone so they keep their own action.
   */
  function handleGridClick(e) {
    const card = e.target.closest(".property-card");
    if (!card) return;
    if (e.target.closest("a, button")) return;
    openProperty(card.dataset.propId);
  }

  function handleGridKeydown(e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest(".property-card");
    if (!card || e.target !== card) return;
    e.preventDefault();
    openProperty(card.dataset.propId);
  }

  function openProperty(propId) {
    if (propId) ZBUI.openPropertyGalleryModal(propId);
  }

  function updateHeaderForLoggedInUser() {
    const session = ZBAuth.getSession();
    const container = document.getElementById("home-nav-actions");
    if (!session || !container) return;

    const dashUrl = ZBAuth.ROLE_HOME[session.role] || "index.html";
    container.innerHTML = `
      <span class="badge badge-blue">${ZBUI.esc(session.role.toUpperCase())}: ${ZBUI.esc(session.name)}</span>
      <a href="${dashUrl}" class="btn btn-primary">My Dashboard</a>
      <button type="button" class="btn btn-outline" onclick="ZBAuth.logout('index.html')">Logout</button>
    `;
  }

  function getFilters() {
    return {
      keyword: document.getElementById("f-keyword").value,
      city: document.getElementById("f-city").value,
      type: document.getElementById("f-type").value,
      minPrice: document.getElementById("f-min-price").value,
      maxPrice: document.getElementById("f-max-price").value,
      minSize: document.getElementById("f-min-size").value,
      maxSize: document.getElementById("f-max-size").value,
    };
  }

  function renderFilteredListings() {
    const allProps = ZBDB.getTable("properties");
    const filtered = ZBDB.filterProperties(allProps, getFilters());
    const grid = document.getElementById("home-listings-grid");
    const countText = document.getElementById("listings-count-text");

    countText.textContent = `Showing ${filtered.length} of ${allProps.length} properties`;

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <h3>No properties matched your search filters</h3>
          <p style="margin-top:6px;">Try widening your price range, size range, or selecting "All Cities".</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered
      .map((prop, idx) => {
        const cover = ZBDB.getPropertyCoverUrl(prop.id);
        const fallback = ZBUI.getFallbackImage(prop.type);
        const photoCount = ZBDB.getPropertyPhotos(prop.id).length;
        return `
        <article class="card property-card" style="--stagger:${idx};"
                 data-prop-id="${ZBUI.esc(prop.id)}"
                 role="button" tabindex="0"
                 aria-label="View details for ${ZBUI.esc(prop.title)}">
          <div class="property-thumb">
            <img class="smooth-img" src="${ZBUI.esc(cover)}" data-fallback="${ZBUI.esc(fallback)}" alt="${ZBUI.esc(prop.title)}" loading="lazy" decoding="async" />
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
              <span class="btn btn-soft btn-sm" aria-hidden="true">View Property</span>
              <a href="property.html?id=${encodeURIComponent(prop.id)}" class="btn btn-primary btn-sm">Inquire / Visit</a>
            </div>
          </div>
        </article>`;
      })
      .join("");

    ZBUI.enhanceSmoothImages(grid);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
