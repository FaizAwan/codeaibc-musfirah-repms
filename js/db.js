/**
 * Commander City Real Estate - Data Tables & Storage Module (js/db.js)
 *
 * Beginner Note:
 * This file simulates a real database inside the browser's localStorage.
 * It keeps 5 main business tables + 1 users table:
 *   1. properties  (houses, apartments, plots, commercial units)
 *   2. photos      (images linked to properties by property_id)
 *   3. owners      (property owners linked to properties by owner_id)
 *   4. inquiries   (buyer questions linked by property_id and buyer_id)
 *   5. visits      (site visit bookings linked by property_id and buyer_id)
 *   6. users       (login accounts with hashed passwords and roles)
 */
(function (global) {
  "use strict";

  const DB_KEY = "commandercity_repms_db_v2";

  const IMG = {
    villa: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
    house: "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80",
    apartment: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80",
    plot: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
    commercial: "https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1200&q=80",
    interior: "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=80",
  };

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function readRaw() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function writeRaw(data) {
    localStorage.setItem(DB_KEY, JSON.stringify(data));
  }

  async function createSeedData() {
    // Hash demo passwords safely before storing
    const agentCreds = await global.ZBCrypto.hashPassword("Agent@123");
    const owner1Creds = await global.ZBCrypto.hashPassword("Owner@123");
    const owner2Creds = await global.ZBCrypto.hashPassword("Owner@123");
    const buyerCreds = await global.ZBCrypto.hashPassword("Buyer@123");

    const owners = [
      {
        id: "own_1",
        user_id: "usr_owner1",
        name: "Tariq Mahmood",
        phone: "0300-4112233",
        email: "owner@commandercity.pk",
        city: "Lahore",
        address: "Block K, DHA Phase 5, Lahore",
        cnic: "35202-1122334-1",
        created_at: "2026-11-01",
      },
      {
        id: "own_2",
        user_id: "usr_owner2",
        name: "Ayesha Siddiqui",
        phone: "0321-8899001",
        email: "ayesha.owner@commandercity.pk",
        city: "Karachi",
        address: "Block 4, Clifton, Karachi",
        cnic: "42301-5566778-2",
        created_at: "2026-11-03",
      },
      {
        id: "own_3",
        user_id: "",
        name: "Kamran Qureshi",
        phone: "0333-5544332",
        email: "kamran.q@example.com",
        city: "Islamabad",
        address: "Sector F-10/3, Islamabad",
        cnic: "61101-9988776-3",
        created_at: "2026-11-05",
      },
    ];

    const users = [
      {
        id: "usr_agent1",
        role: "agent",
        name: "Bilal Ahmed (Senior Agent)",
        email: "agent@commandercity.pk",
        phone: "0301-7778899",
        salt: agentCreds.salt,
        password_hash: agentCreds.hash,
        owner_id: "",
        created_at: "2026-11-01",
      },
      {
        id: "usr_owner1",
        role: "owner",
        name: "Tariq Mahmood",
        email: "owner@commandercity.pk",
        phone: "0300-4112233",
        salt: owner1Creds.salt,
        password_hash: owner1Creds.hash,
        owner_id: "own_1",
        created_at: "2026-11-01",
      },
      {
        id: "usr_owner2",
        role: "owner",
        name: "Ayesha Siddiqui",
        email: "ayesha.owner@commandercity.pk",
        phone: "0321-8899001",
        salt: owner2Creds.salt,
        password_hash: owner2Creds.hash,
        owner_id: "own_2",
        created_at: "2026-11-03",
      },
      {
        id: "usr_buyer1",
        role: "buyer",
        name: "Sara Khan",
        email: "buyer@commandercity.pk",
        phone: "0345-2233445",
        salt: buyerCreds.salt,
        password_hash: buyerCreds.hash,
        owner_id: "",
        created_at: "2026-11-04",
      },
    ];

    const properties = [
      {
        id: "prop_1",
        title: "10 Marla Modern Villa in DHA Phase 5",
        city: "Lahore",
        address: "Street 14, Block K, DHA Phase 5, Lahore",
        price: 38500000,
        size_sqft: 2250,
        size_label: "10 Marla (2,250 Sq. Ft.)",
        type: "House",
        status: "Available",
        bedrooms: 4,
        owner_id: "own_1",
        description: "Brand new double-story designer villa with spacious lounge, modern kitchen, and car porch.",
        created_at: "2026-11-10",
      },
      {
        id: "prop_2",
        title: "3 Bed Sea-View Luxury Apartment",
        city: "Karachi",
        address: "Marine Drive, Block 4, Clifton, Karachi",
        price: 24500000,
        size_sqft: 1850,
        size_label: "1,850 Sq. Ft.",
        type: "Apartment",
        status: "Available",
        bedrooms: 3,
        owner_id: "own_2",
        description: "High-floor sea-facing apartment with 24/7 security, standby generator, and covered parking.",
        created_at: "2026-11-12",
      },
      {
        id: "prop_3",
        title: "1 Kanal Margalla View House",
        city: "Islamabad",
        address: "Street 22, Sector F-10/3, Islamabad",
        price: 85000000,
        size_sqft: 4500,
        size_label: "1 Kanal (4,500 Sq. Ft.)",
        type: "House",
        status: "Available",
        bedrooms: 5,
        owner_id: "own_3",
        description: "Prime location corner house with lush lawn, servant quarter, and scenic Margalla Hills view.",
        created_at: "2026-11-14",
      },
      {
        id: "prop_4",
        title: "5 Marla Prime Corner Residential Plot",
        city: "Rawalpindi",
        address: "Phase 8, Sector B, Bahria Town, Rawalpindi",
        price: 8200000,
        size_sqft: 1125,
        size_label: "5 Marla (1,125 Sq. Ft.)",
        type: "Plot",
        status: "Available",
        bedrooms: 0,
        owner_id: "own_1",
        description: "Levelled possession plot near park and mosque, ideal for immediate family home construction.",
        created_at: "2026-11-15",
      },
      {
        id: "prop_5",
        title: "Commercial Office Floor in Gulberg III",
        city: "Lahore",
        address: "Main Boulevard, Gulberg III, Lahore",
        price: 49000000,
        size_sqft: 3200,
        size_label: "3,200 Sq. Ft.",
        type: "Commercial",
        status: "Available",
        bedrooms: 0,
        owner_id: "own_1",
        description: "Ready-to-move corporate office floor with glass partitions, elevator access, and basement parking.",
        created_at: "2026-11-16",
      },
      {
        id: "prop_6",
        title: "7 Marla Family Home in Model Town",
        city: "Multan",
        address: "Block C, Model Town, Multan",
        price: 16500000,
        size_sqft: 1575,
        size_label: "7 Marla (1,575 Sq. Ft.)",
        type: "House",
        status: "Sold",
        bedrooms: 3,
        owner_id: "own_2",
        description: "Well-maintained single-family home close to schools and main market.",
        created_at: "2026-11-18",
      },
    ];

    const photos = [
      {
        id: "ph_1",
        property_id: "prop_1",
        url: IMG.villa,
        caption: "Front Elevation - DHA Phase 5 Villa",
        is_cover: true,
        created_at: "2026-11-10",
      },
      {
        id: "ph_2",
        property_id: "prop_1",
        url: IMG.interior,
        caption: "Sunlit Main Living Lounge",
        is_cover: false,
        created_at: "2026-11-10",
      },
      {
        id: "ph_3",
        property_id: "prop_2",
        url: IMG.apartment,
        caption: "Clifton Sea-View Residential Tower",
        is_cover: true,
        created_at: "2026-11-12",
      },
      {
        id: "ph_4",
        property_id: "prop_3",
        url: IMG.house,
        caption: "1 Kanal Estate Front Facade - F-10/3 Islamabad",
        is_cover: true,
        created_at: "2026-11-14",
      },
      {
        id: "ph_5",
        property_id: "prop_4",
        url: IMG.plot,
        caption: "Corner Parcel & Surroundings - Bahria Town",
        is_cover: true,
        created_at: "2026-11-15",
      },
      {
        id: "ph_6",
        property_id: "prop_5",
        url: IMG.commercial,
        caption: "Gulberg III Corporate Office Tower",
        is_cover: true,
        created_at: "2026-11-16",
      },
      {
        id: "ph_7",
        property_id: "prop_6",
        url: IMG.villa,
        caption: "Model Town Family Home Exterior",
        is_cover: true,
        created_at: "2026-11-18",
      },
    ];

    const inquiries = [
      {
        id: "inq_1",
        property_id: "prop_1",
        buyer_id: "usr_buyer1",
        buyer_name: "Sara Khan",
        buyer_email: "buyer@commandercity.pk",
        buyer_phone: "0345-2233445",
        message: "Is the price negotiable for a serious cash buyer? Also please confirm gas and electricity meters.",
        reply: "Yes, slightly negotiable. Both gas and electricity meters are installed.",
        status: "In Progress",
        created_at: "2026-11-20",
      },
      {
        id: "inq_2",
        property_id: "prop_2",
        buyer_id: "usr_buyer1",
        buyer_name: "Sara Khan",
        buyer_email: "buyer@commandercity.pk",
        buyer_phone: "0345-2233445",
        message: "What are the monthly society maintenance charges for this apartment?",
        reply: "",
        status: "New",
        created_at: "2026-11-22",
      },
    ];

    const visits = [
      {
        id: "vis_1",
        property_id: "prop_1",
        buyer_id: "usr_buyer1",
        visitor_name: "Sara Khan",
        visitor_phone: "0345-2233445",
        visit_date: "2026-12-15",
        visit_time: "15:00",
        notes: "Family visit to check bedrooms and lawn.",
        status: "Scheduled",
        created_at: "2026-11-21",
      },
      {
        id: "vis_2",
        property_id: "prop_4",
        buyer_id: "usr_buyer1",
        visitor_name: "Sara Khan",
        visitor_phone: "0345-2233445",
        visit_date: "2026-12-18",
        visit_time: "11:30",
        notes: "Inspect plot corner boundaries and street width.",
        status: "Scheduled",
        created_at: "2026-11-23",
      },
    ];

    return {
      users,
      owners,
      properties,
      photos,
      inquiries,
      visits,
    };
  }

  let initPromise = null;

  async function ensureInitialized() {
    const existing = readRaw();
    if (existing && Array.isArray(existing.properties) && Array.isArray(existing.users)) {
      return existing;
    }
    if (!initPromise) {
      initPromise = createSeedData().then((seed) => {
        writeRaw(seed);
        return seed;
      });
    }
    return initPromise;
  }

  function getDB() {
    const data = readRaw();
    if (!data) {
      return { users: [], owners: [], properties: [], photos: [], inquiries: [], visits: [] };
    }
    return data;
  }

  function saveDB(db) {
    writeRaw(db);
  }

  function getTable(tableName) {
    const db = getDB();
    return Array.isArray(db[tableName]) ? db[tableName] : [];
  }

  function findById(tableName, id) {
    return getTable(tableName).find((item) => item.id === id) || null;
  }

  function insertRow(tableName, prefix, rowData) {
    const db = getDB();
    const row = Object.assign(
      { id: makeId(prefix), created_at: todayISO() },
      rowData
    );
    db[tableName].unshift(row);
    saveDB(db);
    return row;
  }

  function updateRow(tableName, id, updates) {
    const db = getDB();
    const idx = db[tableName].findIndex((item) => item.id === id);
    if (idx === -1) return null;
    db[tableName][idx] = Object.assign({}, db[tableName][idx], updates);
    saveDB(db);
    return db[tableName][idx];
  }

  function deleteRow(tableName, id) {
    const db = getDB();
    const before = db[tableName].length;
    db[tableName] = db[tableName].filter((item) => item.id !== id);
    // Clean up child records when deleting a property
    if (tableName === "properties") {
      db.photos = db.photos.filter((p) => p.property_id !== id);
      db.inquiries = db.inquiries.filter((i) => i.property_id !== id);
      db.visits = db.visits.filter((v) => v.property_id !== id);
    }
    saveDB(db);
    return db[tableName].length < before;
  }

  /**
   * Accurate Search Filter for Properties (City, Price, Size, Keyword, Type, Status)
   * Strictly compares numeric values for price and size_sqft so results are always accurate.
   */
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
      return IMG.villa;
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
    const seed = await createSeedData();
    writeRaw(seed);
    return seed;
  }

  global.ZBDB = {
    ensureInitialized,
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