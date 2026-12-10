/**
 * Commander City Real Estate - Authentication & Role Access Module (js/auth.js)
 *
 * Beginner Note:
 * Keeps each user type (agent, owner, buyer) strictly inside their own screens.
 * Passwords are verified against their salted SHA-256 hash.
 * Active login info is stored in sessionStorage WITHOUT password_hash or salt.
 */
(function (global) {
  "use strict";

  const SESSION_KEY = "commandercity_session_v1";

  const ROLE_HOME = {
    agent: "agent.html",
    owner: "owner.html",
    buyer: "buyer.html",
  };

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_err) {
      return null;
    }
  }

  function setSession(user) {
    const safeSession = {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      owner_id: user.owner_id || "",
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(safeSession));
    return safeSession;
  }

  function logout(redirectUrl = "login.html") {
    sessionStorage.removeItem(SESSION_KEY);
    if (redirectUrl) {
      window.location.href = redirectUrl;
    }
  }

  async function login(email, password, expectedRole) {
    await global.ZBDB.ensureInitialized();
    const cleanEmail = (email || "").trim().toLowerCase();
    const users = global.ZBDB.getTable("users");
    const user = users.find((u) => (u.email || "").toLowerCase() === cleanEmail);

    if (!user) {
      return { ok: false, error: "Invalid email or password." };
    }
    if (expectedRole && user.role !== expectedRole) {
      return {
        ok: false,
        error: `This account belongs to the "${user.role.toUpperCase()}" portal. Please switch to the ${user.role} tab.`,
      };
    }

    let valid = false;
    try {
      valid = await global.ZBCrypto.verifyPassword(password, user.salt, user.password_hash);
    } catch (_err) {
      return { ok: false, error: "Could not verify your password. Please try again." };
    }
    if (!valid) {
      return { ok: false, error: "Invalid email or password." };
    }

    const session = setSession(user);
    return { ok: true, session, redirect: ROLE_HOME[user.role] || "index.html" };
  }

  async function register({ role, name, email, phone, city, address, password }) {
    await global.ZBDB.ensureInitialized();
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanName = (name || "").trim();

    if (!["agent", "owner", "buyer"].includes(role)) {
      return { ok: false, error: "Please select a valid role (Agent, Owner, or Buyer)." };
    }
    if (!cleanName || !cleanEmail) {
      return { ok: false, error: "Full name and email are required." };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: "Password must be at least 6 characters long for safety." };
    }

    const users = global.ZBDB.getTable("users");
    if (users.some((u) => (u.email || "").toLowerCase() === cleanEmail)) {
      return { ok: false, error: "An account with this email already exists." };
    }

    let creds;
    try {
      creds = await global.ZBCrypto.hashPassword(password);
    } catch (_err) {
      return { ok: false, error: "Could not secure your password. Please try again." };
    }

    let ownerId = "";
    const newUserId = `usr_${Date.now().toString(36)}`;

    if (role === "owner") {
      const ownerRow = global.ZBDB.insertRow("owners", "own", {
        user_id: newUserId,
        name: cleanName,
        phone: (phone || "").trim(),
        email: cleanEmail,
        city: (city || "Lahore").trim(),
        address: (address || "").trim(),
        cnic: "",
      });
      ownerId = ownerRow.id;
    }

    const db = global.ZBDB.getDB();
    const newUser = {
      id: newUserId,
      role,
      name: cleanName,
      email: cleanEmail,
      phone: (phone || "").trim(),
      salt: creds.salt,
      password_hash: creds.hash,
      owner_id: ownerId,
      created_at: global.ZBDB.todayISO(),
    };
    db.users.unshift(newUser);
    global.ZBDB.saveDB(db);

    const session = setSession(newUser);
    return { ok: true, session, redirect: ROLE_HOME[role] };
  }

  /**
   * Ensures only the authorized role can view a protected page.
   * If not logged in -> sends to login.html?role=...
   * If logged in with a different role -> sends to their own dashboard.
   */
  async function requireRole(allowedRole) {
    await global.ZBDB.ensureInitialized();
    const session = getSession();
    if (!session) {
      window.location.href = `login.html?role=${encodeURIComponent(allowedRole)}`;
      return null;
    }
    if (allowedRole && session.role !== allowedRole) {
      window.location.href = ROLE_HOME[session.role] || "login.html";
      return null;
    }
    return session;
  }

  async function requireAnyLogin() {
    await global.ZBDB.ensureInitialized();
    const session = getSession();
    if (!session) {
      window.location.href = "login.html";
      return null;
    }
    return session;
  }

  global.ZBAuth = {
    ROLE_HOME,
    getSession,
    setSession,
    login,
    register,
    logout,
    requireRole,
    requireAnyLogin,
  };
})(window);
