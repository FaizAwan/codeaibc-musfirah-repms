/**
 * Commander City Real Estate - Login & Registration Page Logic (js/pages/login.js)
 */
(function () {
  "use strict";

  let selectedRole = "agent";
  let mode = "login";
  let busy = false;

  const DEMO_ACCOUNTS = {
    agent: { email: "agent@commandercity.pk", pass: "Agent@123" },
    owner: { email: "owner@commandercity.pk", pass: "Owner@123" },
    buyer: { email: "buyer@commandercity.pk", pass: "Buyer@123" },
  };

  function showError(msg) {
    const el = document.getElementById("auth-error");
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function setBusy(isBusy, submitId, idleLabel) {
    busy = isBusy;
    const btn = document.getElementById(submitId);
    if (!btn) return;
    btn.disabled = isBusy;
    btn.textContent = isBusy ? "Please wait..." : idleLabel;
  }

  function updateRoleUI(role) {
    selectedRole = ["agent", "owner", "buyer"].includes(role) ? role : "agent";
    document.querySelectorAll(".role-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.role === selectedRole);
    });
    const label = selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1);
    document.getElementById("login-submit-btn").textContent = `Login as ${label}`;
    document.getElementById("reg-submit-btn").textContent = `Create ${label} Account`;

    const ownerFields = document.getElementById("owner-extra-fields");
    ownerFields.classList.toggle("hidden", selectedRole !== "owner");
    showError("");
  }

  function updateModeUI(nextMode) {
    mode = nextMode;
    document.getElementById("mode-login-btn").classList.toggle("active", mode === "login");
    document.getElementById("mode-register-btn").classList.toggle("active", mode === "register");
    document.getElementById("login-form").classList.toggle("hidden", mode !== "login");
    document.getElementById("register-form").classList.toggle("hidden", mode !== "register");
    showError("");
  }

  window.fillDemo = function (role) {
    updateModeUI("login");
    updateRoleUI(role);
    const demo = DEMO_ACCOUNTS[role];
    if (demo) {
      document.getElementById("login-email").value = demo.email;
      document.getElementById("login-password").value = demo.pass;
    }
  };

  async function init() {
    try {
      await ZBDB.ensureInitialized();
    } catch (_err) {
      showError("Could not load the local database. Please reload the page.");
      return;
    }

    // If already logged in, go straight to the matching dashboard
    const existing = ZBAuth.getSession();
    if (existing && ZBAuth.ROLE_HOME[existing.role]) {
      window.location.href = ZBAuth.ROLE_HOME[existing.role];
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const urlRole = params.get("role");
    updateRoleUI(urlRole || "agent");

    document.querySelectorAll(".role-tab").forEach((btn) => {
      btn.addEventListener("click", () => updateRoleUI(btn.dataset.role));
    });

    document.getElementById("mode-login-btn").addEventListener("click", () => updateModeUI("login"));
    document.getElementById("mode-register-btn").addEventListener("click", () => updateModeUI("register"));

    document.getElementById("toggle-login-pw").addEventListener("click", (e) => {
      const pw = document.getElementById("login-password");
      const isHidden = pw.type === "password";
      pw.type = isHidden ? "text" : "password";
      e.target.textContent = isHidden ? "Hide" : "Show";
    });

    document.getElementById("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      showError("");
      const email = document.getElementById("login-email").value;
      const password = document.getElementById("login-password").value;
      const label = `Login as ${selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1)}`;

      setBusy(true, "login-submit-btn", label);
      let res;
      try {
        res = await ZBAuth.login(email, password, selectedRole);
      } catch (_err) {
        res = { ok: false, error: "Something went wrong while signing in. Please try again." };
      }
      if (!res.ok) {
        setBusy(false, "login-submit-btn", label);
        showError(res.error);
        return;
      }
      window.location.href = res.redirect;
    });

    document.getElementById("register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      showError("");
      const password = document.getElementById("reg-password").value;
      const confirm = document.getElementById("reg-confirm").value;
      if (password !== confirm) {
        showError("Passwords do not match.");
        return;
      }
      const label = `Create ${selectedRole.charAt(0).toUpperCase() + selectedRole.slice(1)} Account`;

      setBusy(true, "reg-submit-btn", label);
      let res;
      try {
        res = await ZBAuth.register({
          role: selectedRole,
          name: document.getElementById("reg-name").value,
          phone: document.getElementById("reg-phone").value,
          email: document.getElementById("reg-email").value,
          city: document.getElementById("reg-city").value,
          address: document.getElementById("reg-address").value,
          password,
        });
      } catch (_err) {
        res = { ok: false, error: "Something went wrong while creating your account. Please try again." };
      }
      if (!res.ok) {
        setBusy(false, "reg-submit-btn", label);
        showError(res.error);
        return;
      }
      window.location.href = res.redirect;
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
