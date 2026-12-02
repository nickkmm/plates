const LOGIN_PATH = "/login";

// Same rule as is_safe_next in app/shared/auth.py: only a same-origin relative
// path ("/records?page=2"), never "//host", "/\\host" or an absolute URL.
export function safeNextPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  // Browsers drop tabs and newlines from URLs, so "/\t/host" would become
  // "//host": parse it against a placeholder origin and keep it only if it
  // stays on that origin.
  const base = "http://same-origin.invalid";
  if (new URL(value, base).origin !== base) return "/";
  return value;
}

// Where to send the user when the session can't be refreshed, or null when
// they're already on the login page (no redirect loop).
export function loginRedirectPath(pathname: string, search: string): string | null {
  if (pathname === LOGIN_PATH) return null;
  return `${LOGIN_PATH}?next=${encodeURIComponent(safeNextPath(pathname + search))}`;
}

// A full navigation, not the Next router: /login is the Next screen, but the
// page the user comes back to after signing in may still be a Flask page.
export function redirectToLogin(target: string): void {
  window.location.assign(target);
}
