/**
 * Commander City Real Estate - Python-Backed Authentication Module (repms/static/js/auth.js)
 * Mirrors ZBAuth while delegating login, registration, and sessions to Python /api/auth/*.
 */
(function (global) {
  "use strict";

  const ROLE_HOME = {
    agent: "agent.html",
    owner: "owner.html",
    buyer: "buyer.html",
  };

  function getSession() {
    return global.__REPMS_SESSION || null;
  }

  function setSession(user) {
    if (!user) {
      global.__REPMS_SESSION = null;
      return null;
    }
    const safeSession = {
      id: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      owner_id: user.owner_id || "",
    };
    global.__REPMS_SESSION = safeSession;
    return safeSession;
  }

  function logout(redirectUrl = "login.html") {
    global.__REPMS_SESSION = null;
    fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      keepalive: true,
    })
      .catch(() => {})
      .finally(() => {
        if (redirectUrl) {
          window.location.href = redirectUrl;
        }
      });
  }

  async function login(email, password, expectedRole) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, expectedRole }),
    });
    const data = await res.json().catch(() => ({ ok: false, error: "Invalid server response." }));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || "Invalid email or password." };
    }
    const session = setSession(data.session);
    return {
      ok: true,
      session,
      redirect: data.redirect || ROLE_HOME[session.role] || "index.html",
    };
  }

  async function register({ role, name, email, phone, city, address, password }) {
    const res = await fetch("/api/auth/register", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, name, email, phone, city, address, password }),
    });
    const data = await res.json().catch(() => ({ ok: false, error: "Invalid server response." }));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || "Could not create account." };
    }
    const session = setSession(data.session);
    return {
      ok: true,
      session,
      redirect: data.redirect || ROLE_HOME[role] || "index.html",
    };
  }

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
