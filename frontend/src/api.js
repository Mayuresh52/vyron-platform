const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? "https://vyron-gym-saas.onrender.com" : "")
).replace(/\/+$/, "");
const CREDENTIALS_MODE = API_BASE_URL ? "include" : "same-origin";

let cachedCsrfToken = null;

// Organization context
const ACTIVE_ORG_KEY = "vyron_active_org_id";

export function getActiveOrganizationId() {
  try {
    return localStorage.getItem(ACTIVE_ORG_KEY);
  } catch {
    return null;
  }
}

export function setActiveOrganizationId(orgId) {
  try {
    if (orgId) {
      localStorage.setItem(ACTIVE_ORG_KEY, String(orgId));
    } else {
      localStorage.removeItem(ACTIVE_ORG_KEY);
    }
  } catch {
    // Storage can be blocked; the feature still works, it just forgets.
  }
}

export async function fetchMyOrganizations() {
  const data = await api("/organizations/mine/");
  return data.results || data || [];
}

function clearActiveOrganization() {
  try {
    localStorage.removeItem(ACTIVE_ORG_KEY);
  } catch {
    // Storage can be blocked
  }
}

export function buildUrl(path) {
  return `${API_BASE_URL}/api${path}`;
}

function getCookie(name) {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

async function ensureCsrfToken() {
  const cookieToken = getCookie("csrftoken");
  if (cookieToken) {
    cachedCsrfToken = cookieToken;
    return cookieToken;
  }
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  const res = await fetch(buildUrl("/auth/csrf/"), {
    credentials: CREDENTIALS_MODE,
  });
  const data = await res.json().catch(() => null);
  cachedCsrfToken = getCookie("csrftoken") || data?.csrfToken || null;
  return cachedCsrfToken;
}

export async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  if (method !== "GET" && method !== "HEAD") {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers["X-CSRFToken"] = csrfToken;
    }
  }

  // Attach organization header if active org is set
  const activeOrgId = getActiveOrganizationId();
  if (activeOrgId) {
    headers["X-Organization-ID"] = activeOrgId;
  }

  // File uploads: the browser must set the multipart header itself.
  const isUpload = body instanceof FormData;
  if (body !== undefined && !isUpload) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(buildUrl(path), {
    method,
    headers,
    credentials: CREDENTIALS_MODE,
    body:
      body === undefined ? undefined : isUpload ? body : JSON.stringify(body),
  });

  // Clear org context on 403 invalid-org response
  if (response.status === 403) {
    const data = await response.json().catch(() => null);
    if (data?.detail?.includes("organization") || data?.detail?.includes("invalid-org")) {
      clearActiveOrganization();
    }
    if (method !== "GET" && method !== "HEAD") {
      cachedCsrfToken = null;
    }
  }

  const data =
    response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error("Request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

// Turns any Django/DRF error shape (strings, lists, nested objects)
// into one readable sentence.
function flatten(value) {
  if (Array.isArray(value)) return value.map(flatten).join(" ");
  if (value && typeof value === "object") {
    return Object.entries(value)
      .map(([key, inner]) => `${key}: ${flatten(inner)}`)
      .join(" ");
  }
  return String(value);
}

export function errorText(error) {
  const data = error?.data;
  if (!data) return "Something went wrong. Please try again.";
  if (typeof data.detail === "string") return data.detail;
  return flatten(data);
}