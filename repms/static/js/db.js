/**
 * Commander City Real Estate - Python-Backed Data Module (repms/static/js/db.js)
 * Mirrors the exact ZBDB API while persisting to Python SQLite via /api/*.
 */
(function (global) {
  "use strict";

  const IMG_VILLA =
    "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80";

  let cache = {
    properties: [],
    photos: [],
    owners: [],
    inquiries: [],
    visits: [],
    consultations: [],
    cities: ["Faisalabad", "Islamabad", "Karachi", "Lahore", "Multan", "Rawalpindi"],
  };

  let initPromise = null;

  function applyBootstrap(data) {
    if (!data || typeof data !== "object") return cache;
    cache = {
      properties: Array.isArray(data.properties) ? data.properties : [],
      photos: Array.isArray(data.photos) ? data.photos : [],
      owners: Array.isArray(data.owners) ? data.owners : [],
      inquiries: Array.isArray(data.inquiries) ? data.inquiries : [],
      visits: Array.isArray(data.visits) ? data.visits : [],
      consultations: Array.isArray(data.consultations) ? data.consultations : [],
      cities: Array.isArray(data.cities) ? data.cities : cache.cities,
    };
    if ("session" in data) {
      global.__REPMS_SESSION = data.session || null;
    }
    return cache;
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: Object.assign({ "Content-Type": "application/json" }, options.headers || {}),
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    if (data.bootstrap) {
      applyBootstrap(data.bootstrap);
    }
    return data;
  }

  async function ensureInitialized(force = false) {
    if (!initPromise || force) {
      initPromise = apiJson("/api/bootstrap", { method: "GET" }).then((data) => applyBootstrap(data));
    }
    return initPromise;
  }

  function getDB() {
    return cache;
  }

  function saveDB(db) {
    cache = db || cache;
  }

  function getTable(tableName) {
    return Array.isArray(cache[tableName]) ? cache[tableName] : [];
  }

  function findById(tableName, id) {
    return getTable(tableName).find((item) => item.id === id) || null;
  }

  async function insertRow(tableName, _prefix, rowData) {
    const data = await apiJson(`/api/rows/${encodeURIComponent(tableName)}`, {
      method: "POST",
      body: JSON.stringify(rowData),
    });
    return data.row;
  }

  async function updateRow(tableName, id, updates) {
    const data = await apiJson(`/api/rows/${encodeURIComponent(tableName)}/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
    return data.row;
  }

  async function deleteRow(tableName, id) {
    const data = await apiJson(`/api/rows/${encodeURIComponent(tableName)}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return Boolean(data.deleted);
  }

  function filterProperties(list, filters = {}) {
    const keyword = (filters.keyword || "").trim().toLowerCase();
    const city = (filters.city || "").trim().toLowerCase();
    const type = (filters.type || "").trim().toLowerCase();
    const status = (filters.status || "").trim().toLowerCase();

    const minPrice = filters.minPrice !== undefined && filters.minPrice !== "" ? Number(filters.minPrice) : null;
    const maxPrice = filters.maxPrice !== undefined && filters.maxPrice !== "" ? Number(filters.maxPrice) : null;
    const minSize = filters.minSize !== undefined && filters.minSize !== "" ? Number(filters.minSize) : null;
    const maxSize = filters.maxSize !== undefined && filters.maxSize !== "" ? Number(filters.maxSize) : null;

    return list.filter((prop) => {
      const propPrice = Number(prop.price) || 0;
      const propSize = Number(prop.size_sqft) || 0;
      const propCity = (prop.city || "").trim().toLowerCase();
      const propType = (prop.type || "").trim().toLowerCase();
      const propStatus = (prop.status || "").trim().toLowerCase();

      if (city && city !== "all" && propCity !== city) {
        return false;
      }
      if (type && type !== "all" && propType !== type) {
        return false;
      }
      if (status && status !== "all" && propStatus !== status) {
        return false;
      }
      if (minPrice !== null && !Number.isNaN(minPrice) && propPrice < minPrice) {
        return false;
      }
      if (maxPrice !== null && !Number.isNaN(maxPrice) && propPrice > maxPrice) {
        return false;
      }
      if (minSize !== null && !Number.isNaN(minSize) && propSize < minSize) {
        return false;
      }
      if (maxSize !== null && !Number.isNaN(maxSize) && propSize > maxSize) {
        return false;
      }
      if (keyword) {
        const haystack = [
          prop.title,
          prop.city,
          prop.address,
          prop.type,
          prop.size_label,
          prop.description,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(keyword)) {
          return false;
        }
      }
      return true;
    });
  }

  function getPropertyCoverUrl(propertyId) {
    const photos = getTable("photos").filter((p) => p.property_id === propertyId);
    if (photos.length === 0) {
      return IMG_VILLA;
    }
    const cover = photos.find((p) => p.is_cover) || photos[0];
    return cover.url;
  }

  function getPropertyPhotos(propertyId) {
    return getTable("photos").filter((p) => p.property_id === propertyId);
  }

  function getUniqueCities() {
    const set = new Set(["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Multan", "Faisalabad"]);
    getTable("properties").forEach((p) => {
      if (p.city && p.city.trim()) set.add(p.city.trim());
    });
    return Array.from(set).sort();
  }

  async function resetDemoDatabase() {
    const data = await apiJson("/api/reset-demo", { method: "POST", body: "{}" });
    return data.bootstrap || cache;
  }

  global.ZBDB = {
    ensureInitialized,
    applyBootstrap,
    getDB,
    saveDB,
    getTable,
    findById,
    insertRow,
    updateRow,
    deleteRow,
    filterProperties,
    getPropertyCoverUrl,
    getPropertyPhotos,
    getUniqueCities,
    resetDemoDatabase,
    todayISO,
  };
})(window);
