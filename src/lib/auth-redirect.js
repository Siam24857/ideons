/**
 * Return-URL helpers for the authentication flow.
 *
 * Only same-origin, internal paths are accepted. Absolute URLs,
 * protocol-relative URLs ("//evil.com"), backslash tricks, control characters
 * and the authentication pages themselves are rejected so the sign-in and
 * sign-up screens can never become an open redirect.
 *
 * The last visited page is also remembered in sessionStorage for entry points
 * that cannot pass a `callbackURL` query parameter (e.g. the navigation links).
 * This keeps the return path available after a page refresh.
 */

export const DEFAULT_RETURN_PATH = "/";
export const DEFAULT_SIGNUP_RETURN_PATH = "/signin";

const REMEMBER_KEY = "ideons.auth.returnPath";
const AUTH_PATHS = new Set(["/signin", "/signup"]);

function isAuthPath(pathname) {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  return AUTH_PATHS.has(normalized);
}

function currentOrigin() {
  if (typeof window !== "undefined" && window.location) {
    return window.location.origin;
  }
  return "http://localhost";
}

/**
 * Returns a safe internal path (pathname + search + hash) or `fallback`.
 */
export function sanitizeReturnPath(value, fallback = DEFAULT_RETURN_PATH) {
  if (typeof value !== "string") return fallback;

  const raw = value.trim();
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }
  if (/[\u0000-\u001F\u007F]/.test(raw)) return fallback;

  try {
    const origin = currentOrigin();
    const target = new URL(raw, origin);
    if (target.origin !== origin) return fallback;
    if (isAuthPath(target.pathname)) return fallback;
    if (target.pathname.startsWith("/api/")) return fallback;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}

/** Remembers the current page so it can be restored after authentication. */
export function rememberReturnPath(pathname, search = "") {
  if (typeof window === "undefined") return;
  const candidate = `${pathname || "/"}${search || ""}`;
  const safe = sanitizeReturnPath(candidate, "");
  if (!safe) return;
  try {
    window.sessionStorage.setItem(REMEMBER_KEY, safe);
  } catch {
    // Storage can be unavailable (private mode); the query parameter still works.
  }
}

/** Reads the remembered page, if any. */
export function getRememberedReturnPath(fallback = DEFAULT_RETURN_PATH) {
  if (typeof window === "undefined") return fallback;
  try {
    return sanitizeReturnPath(window.sessionStorage.getItem(REMEMBER_KEY), fallback);
  } catch {
    return fallback;
  }
}

/** Clears the remembered page after a successful authentication. */
export function clearRememberedReturnPath() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/**
 * Resolves the page to return to.
 * Priority: validated `callbackURL` query parameter, then the remembered page,
 * then the caller's safe default.
 */
export function resolveReturnPath(search, fallback = DEFAULT_RETURN_PATH) {
  if (typeof window === "undefined") return fallback;
  const params = new URLSearchParams(search ?? window.location.search);
  const requested = params.get("callbackURL");
  if (requested) return sanitizeReturnPath(requested, fallback);
  return getRememberedReturnPath(fallback);
}
