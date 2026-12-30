// js/api.js
const SESSION_KEY = "go_session_token";
const API_VERSION = 3;

function readSessionToken() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || "";
  } catch {
    return "";
  }
}

function writeSessionToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage restrictions in sandboxed/iframe views
  }
}

export function createGrooveApi({ baseUrl = "" } = {}) {
  const endpoint = String(baseUrl || "").trim();
  let sessionToken = readSessionToken();

  function isConfigured() {
    return Boolean(endpoint);
  }

  function hasSession() {
    return Boolean(sessionToken);
  }

  function setSession(token) {
    sessionToken = String(token || "").trim();
    writeSessionToken(sessionToken);
  }

  function clearSession() {
    setSession("");
  }

  async function request({ method = "GET", action, params = {}, body = null, requiresAuth = false }) {
    if (!endpoint) {
      return {
        ok: false,
        offlineMock: true,
        error: "API endpoint not configured yet (set groove-api-url).",
      };
    }

    if (requiresAuth && !sessionToken) {
      return {
        ok: false,
        code: "AUTH_REQUIRED",
        error: "Member OTP session required.",
      };
    }

    const url = new URL(endpoint);
    url.searchParams.set("v", String(API_VERSION));
    url.searchParams.set("action", action);

    if (method === "GET") {
      if (sessionToken) {
        url.searchParams.set("sessionToken", sessionToken);
      }
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          url.searchParams.set(key, String(value));
        }
      });
    }

    const options = { method, headers: {} };

    if (method === "POST") {
      options.headers["Content-Type"] = "text/plain;charset=utf-8";
      options.body = JSON.stringify({
        version: API_VERSION,
        action,
        sessionToken: sessionToken || undefined,
        payload: body || {},
      });
    }

    const res = await fetch(url.toString(), options);
    const data = await res.json();

    if (!res.ok || data.ok === false) {
      if (data?.code === "SESSION_EXPIRED") {
        clearSession();
      }
      return {
        ok: false,
        code: data?.code || "API_ERROR",
        error: data?.error || `Request failed (${res.status})`,
      };
    }

    return data;
  }

  return {
    isConfigured,
    hasSession,
    setSession,
    clearSession,

    // Public reads
    getPublicFeed() {
      return request({ method: "GET", action: "public_feed" });
    },

    // Member reads
    getMemberFeed(scope = "all") {
      return request({
        method: "GET",
        action: "member_feed",
        params: { scope },
        requiresAuth: true,
      });
    },

    // OTP auth
    requestOtp(email) {
      return request({
        method: "POST",
        action: "auth_request_otp",
        body: { email: String(email || "").trim().toLowerCase() },
      });
    },

    verifyOtp(email, code) {
      return request({
        method: "POST",
        action: "auth_verify_otp",
        body: {
          email: String(email || "").trim().toLowerCase(),
          code: String(code || "").trim(),
        },
      }).then((res) => {
        if (res.ok && res.sessionToken) {
          setSession(res.sessionToken);
        }
        return res;
      });
    },

    // Band availability drafts (call only after UI approval gate)
    saveAvailabilityDraft({ bandSlug, draftId = null, note, dates = [] }) {
      return request({
        method: "POST",
        action: "save_availability",
        body: { bandSlug, draftId, note, dates },
        requiresAuth: true,
      });
    },

    deleteAvailabilityDraft({ bandSlug, draftId }) {
      return request({
        method: "POST",
        action: "delete_availability",
        body: { bandSlug, draftId },
        requiresAuth: true,
      });
    },

    // Scheduling & Jam picks
    runBelirleyici({ slots, restDays = 14, commitDraft = false }) {
      return request({
        method: "POST",
        action: "run_belirleyici",
        body: { slots, restDays, commitDraft },
        requiresAuth: true,
      });
    },

    pickJamLineup({ seed, songId, rolesNeeded }) {
      return request({
        method: "POST",
        action: "pick_jam_lineup",
        body: { seed, songId, rolesNeeded },
        requiresAuth: true,
      });
    },
  };
}
