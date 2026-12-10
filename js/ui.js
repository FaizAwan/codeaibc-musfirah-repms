/**
 * Commander City Real Estate - Shared UI Helpers (js/ui.js)
 *
 * Beginner Note:
 * Helper functions for safe HTML rendering (esc), formatting PKR prices,
 * showing toast notifications, opening/closing modals, and reading image files.
 */
(function (global) {
  "use strict";

  function esc(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatPrice(num) {
    const n = Number(num) || 0;
    if (n >= 10000000) {
      const crore = (n / 10000000).toFixed(2).replace(/\.00$/, "");
      return `PKR ${n.toLocaleString("en-PK")} (${crore} Crore)`;
    }
    if (n >= 100000) {
      const lac = (n / 100000).toFixed(2).replace(/\.00$/, "");
      return `PKR ${n.toLocaleString("en-PK")} (${lac} Lac)`;
    }
    return `PKR ${n.toLocaleString("en-PK")}`;
  }

  function formatShortPrice(num) {
    const n = Number(num) || 0;
    if (n >= 10000000) {
      return `PKR ${(n / 10000000).toFixed(2).replace(/\.00$/, "")} Crore`;
    }
    if (n >= 100000) {
      return `PKR ${(n / 100000).toFixed(2).replace(/\.00$/, "")} Lac`;
    }
    return `PKR ${n.toLocaleString("en-PK")}`;
  }

  function formatSize(sqft, label) {
    const n = Number(sqft) || 0;
    if (label && String(label).trim()) return label;
    const marla = (n / 225).toFixed(1).replace(/\.0$/, "");
    return `${n.toLocaleString()} Sq. Ft. (${marla} Marla)`;
  }

  function statusBadge(status) {
    const s = (status || "").toLowerCase();
    if (["available", "completed", "approved", "closed"].includes(s)) {
      return `<span class="badge badge-green">${esc(status)}</span>`;
    }
    if (["in progress", "scheduled", "pending", "rented"].includes(s)) {
      return `<span class="badge badge-blue">${esc(status)}</span>`;
    }
    if (["new"].includes(s)) {
      return `<span class="badge badge-amber">${esc(status)}</span>`;
    }
    if (["sold", "cancelled"].includes(s)) {
      return `<span class="badge badge-red">${esc(status)}</span>`;
    }
    return `<span class="badge badge-blue">${esc(status)}</span>`;
  }

  let toastTimer = null;
  function showToast(message) {
    let el = document.getElementById("zb-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "zb-toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
    }, 3000);
  }

  function getFallbackImage(type) {
    const t = String(type || "").toLowerCase();
    if (t === "apartment") return "assets/images/apartment-karachi.svg";
    if (t === "plot") return "assets/images/plot-rawalpindi.svg";
    if (t === "commercial") return "assets/images/commercial-lahore.svg";
    return "assets/images/villa-lahore.svg";
  }

  function enhanceSmoothImages(root) {
    const scope = root || document;
    scope.querySelectorAll("img").forEach((img) => {
      const markLoaded = () => {
        img.classList.add("is-loaded");
        const thumb = img.closest(".property-thumb");
        if (thumb) thumb.classList.add("loaded");
      };
      const applyFallback = () => {
        if (img.dataset.fallback && !img.dataset.fbApplied) {
          img.dataset.fbApplied = "1";
          img.src = img.dataset.fallback;
        } else {
          markLoaded();
        }
      };

      if (img.dataset.fallback && !img.dataset.fbBound) {
        img.dataset.fbBound = "1";
        img.addEventListener("error", applyFallback);
      }
      if (img.complete) {
        if (img.naturalWidth > 0) {
          markLoaded();
        } else {
          applyFallback();
        }
      } else {
        img.addEventListener("load", markLoaded, { once: true });
      }
    });
  }

  function syncBodyModalLock() {
    const hasOpen = document.querySelector(".modal-backdrop.open");
    document.body.style.overflow = hasOpen ? "hidden" : "";
  }

  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    void el.offsetWidth;
    el.classList.add("open");
    syncBodyModalLock();
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    el.classList.remove("open");
    syncBodyModalLock();
  }

  // Smooth global backdrop-click, Escape-key close, and sticky navbar elevation
  document.addEventListener("click", (e) => {
    if (e.target && e.target.classList && e.target.classList.contains("modal-backdrop")) {
      e.target.classList.remove("open");
      syncBodyModalLock();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
      syncBodyModalLock();
    }
  });

  window.addEventListener(
    "scroll",
    () => {
      const nav = document.querySelector(".navbar");
      if (nav) nav.classList.toggle("scrolled", window.scrollY > 16);
    },
    { passive: true }
  );

  function populateCityOptions(selectEl, includeAll = true) {
    if (!selectEl) return;
    const cities = global.ZBDB.getUniqueCities();
    const current = selectEl.value;
    selectEl.innerHTML = includeAll ? `<option value="all">All Cities</option>` : "";
    cities.forEach((city) => {
      const opt = document.createElement("option");
      opt.value = city;
      opt.textContent = city;
      selectEl.appendChild(opt);
    });
    if (current && Array.from(selectEl.options).some((opt) => opt.value === current)) {
      selectEl.value = current;
    } else if (includeAll) {
      selectEl.value = "all";
    }
  }

  function readImageFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("No file selected"));
      if (file.size > 1200000) {
        return reject(new Error("Please pick an image smaller than 1.2 MB for browser storage."));
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.readAsDataURL(file);
    });
  }

  function openPropertyGalleryModal(propertyId) {
    const prop = global.ZBDB.findById("properties", propertyId);
    if (!prop) return;
    const photos = global.ZBDB.getPropertyPhotos(propertyId);
    const owner = global.ZBDB.findById("owners", prop.owner_id);
    const fallbackUrl = getFallbackImage(prop.type);

    let modal = document.getElementById("zb-gallery-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "zb-gallery-modal";
      modal.className = "modal-backdrop";
      document.body.appendChild(modal);
    }

    const sortedPhotos = photos.slice().sort((a, b) => Number(Boolean(b.is_cover)) - Number(Boolean(a.is_cover)));
    const firstPhoto = sortedPhotos[0];

    const galleryHtml =
      sortedPhotos.length > 0
        ? `
          <div class="gallery-stage">
            <img id="zb-gallery-hero-img" src="${esc(firstPhoto.url)}" data-fallback="${esc(fallbackUrl)}" alt="${esc(firstPhoto.caption || prop.title)}" decoding="async" />
            <div class="gallery-stage-caption">
              <span id="zb-gallery-hero-caption">${esc(firstPhoto.caption || "Property Photograph")}</span>
              <span id="zb-gallery-hero-badge">${firstPhoto.is_cover ? '<span class="badge badge-blue">Cover Photo</span>' : ""}</span>
            </div>
          </div>
          ${
            sortedPhotos.length > 1
              ? `<div class="gallery-thumbs">
                  ${sortedPhotos
                    .map(
                      (ph, idx) => `
                    <button type="button" class="gallery-thumb-btn ${idx === 0 ? "active" : ""}" data-idx="${idx}" aria-label="${esc(ph.caption || `Photo ${idx + 1}`)}">
                      <img src="${esc(ph.url)}" data-fallback="${esc(fallbackUrl)}" alt="${esc(ph.caption || prop.title)}" loading="lazy" decoding="async" />
                    </button>`
                    )
                    .join("")}
                </div>`
              : ""
          }`
        : `<div class="empty-state">No photos uploaded for this property yet.</div>`;

    modal.innerHTML = `
      <div class="modal" style="max-width:800px;">
        <div class="modal-header">
          <h3>${esc(prop.title)}</h3>
          <button class="modal-close" type="button" onclick="ZBUI.closeModal('zb-gallery-modal')">&times;</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <div>
              <div class="property-price">${formatPrice(prop.price)}</div>
              <div style="color:var(--text-muted);font-size:0.9rem;">
                <strong>City:</strong> ${esc(prop.city)} &bull;
                <strong>Size:</strong> ${esc(formatSize(prop.size_sqft, prop.size_label))} &bull;
                <strong>Type:</strong> ${esc(prop.type)}
              </div>
              <div style="color:var(--text-muted);font-size:0.88rem;margin-top:4px;">
                <strong>Address:</strong> ${esc(prop.address)}
              </div>
              ${owner ? `<div style="color:var(--text-muted);font-size:0.88rem;margin-top:2px;"><strong>Owner:</strong> ${esc(owner.name)} (${esc(owner.phone)})</div>` : ""}
            </div>
            <div>${statusBadge(prop.status)}</div>
          </div>
          <p style="margin-bottom:16px;font-size:0.94rem;">${esc(prop.description)}</p>
          <h4 style="margin-bottom:10px;color:var(--navy-900);">Property Gallery (${sortedPhotos.length})</h4>
          ${galleryHtml}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" type="button" onclick="ZBUI.closeModal('zb-gallery-modal')">Close</button>
        </div>
      </div>
    `;

    enhanceSmoothImages(modal);

    const heroImg = modal.querySelector("#zb-gallery-hero-img");
    const heroCaption = modal.querySelector("#zb-gallery-hero-caption");
    const heroBadge = modal.querySelector("#zb-gallery-hero-badge");
    modal.querySelectorAll(".gallery-thumb-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ph = sortedPhotos[Number(btn.dataset.idx)];
        if (!ph || !heroImg) return;
        modal.querySelectorAll(".gallery-thumb-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        heroImg.style.opacity = "0";
        setTimeout(() => {
          heroImg.src = ph.url;
          heroImg.alt = ph.caption || prop.title;
          if (heroCaption) heroCaption.textContent = ph.caption || "Property Photograph";
          if (heroBadge) heroBadge.innerHTML = ph.is_cover ? '<span class="badge badge-blue">Cover Photo</span>' : "";
          heroImg.style.opacity = "1";
        }, 140);
      });
    });

    openModal("zb-gallery-modal");
  }

  global.ZBUI = {
    esc,
    formatPrice,
    formatShortPrice,
    formatSize,
    statusBadge,
    showToast,
    openModal,
    closeModal,
    getFallbackImage,
    enhanceSmoothImages,
    populateCityOptions,
    readImageFileAsDataURL,
    openPropertyGalleryModal,
  };
})(window);
