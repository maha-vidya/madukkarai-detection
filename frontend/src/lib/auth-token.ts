const TOKEN_KEYS = ["astrox.token", "token", "access_token", "jwt"] as const;
const AUTH_KEY = "astrox.auth";

/** Read the JWT issued by the backend from localStorage. */
export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  for (const key of TOKEN_KEYS) {
    const value = window.localStorage.getItem(key);
    if (value && value !== "null" && value !== "undefined") return value.replace(/^"|"$/g, "");
  }
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { token?: string; access_token?: string };
      return parsed.token ?? parsed.access_token ?? null;
    }
  } catch {
    /* ignore malformed payloads */
  }
  return null;
}

/** Remove every persisted auth artefact (used by Logout). */
export function clearAuthStorage() {
  if (typeof window === "undefined") return;
  for (const key of TOKEN_KEYS) window.localStorage.removeItem(key);
  window.localStorage.removeItem(AUTH_KEY);
}
