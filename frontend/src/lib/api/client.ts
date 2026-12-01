import createClient from "openapi-fetch";
import type { Middleware } from "openapi-fetch";
import { networkError, toNetworkError } from "@/lib/api/errors";
import { loginRedirectPath, redirectToLogin } from "@/lib/api/login-redirect";
import type { paths } from "@/lib/api/schema";

const REQUESTED_WITH = { "X-Requested-With": "XMLHttpRequest" };

// A 401 on these is the answer itself: refreshing would loop.
const NO_REFRESH_PATHS = new Set(["/api/auth/refresh", "/api/auth/login", "/api/auth/logout"]);

type RefreshOutcome = "refreshed" | "rejected" | "network_error";

// The refresh token is rotated on every use and reusing an old one revokes
// the whole session, so every 401 that arrives while a refresh is running
// waits for that same refresh (single-flight). The browser holds one tab's
// state here; the server never runs it (no refresh on the server).
let refreshing: Promise<RefreshOutcome> | null = null;

async function refreshSession(): Promise<RefreshOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: REQUESTED_WITH,
    });
  } catch {
    // A connection blip must not log the user out and lose their work.
    return "network_error";
  }
  if (response.ok) return "refreshed";
  // Inside the shared refresh, so it navigates once however many requests failed.
  const target = loginRedirectPath(window.location.pathname, window.location.search);
  if (target) redirectToLogin(target);
  return "rejected";
}

function sharedRefresh(): Promise<RefreshOutcome> {
  refreshing ??= refreshSession().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

// fetch consumes the request body, so each request is cloned before it goes
// out, to retry it with the same method, URL, headers and body.
const pending = new Map<string, Request>();

const refreshOn401: Middleware = {
  onRequest({ request, id }) {
    pending.set(id, request.clone());
  },
  async onResponse({ response, schemaPath, id }) {
    const original = pending.get(id);
    pending.delete(id);
    if (response.status !== 401 || !original || NO_REFRESH_PATHS.has(schemaPath)) return;

    const outcome = await sharedRefresh();
    if (outcome === "network_error") throw networkError();
    // Refresh refused: the 401 goes back to the caller (an ApiError).
    if (outcome === "rejected") return;
    // Retried once, outside the middleware: a second 401 is returned as is.
    try {
      return await fetch(original);
    } catch {
      throw networkError();
    }
  },
  onError({ id, error }) {
    pending.delete(id);
    return toNetworkError({ error });
  },
};

// The paths in openapi.json already start with /api, so requests go to the
// same origin the page was served from.
export const api = createClient<paths>({
  baseUrl: "",
  // The session lives in the access-token cookie.
  credentials: "include",
  // Required on every /api request (docs/WEB.md, "JSON API (/api)").
  headers: REQUESTED_WITH,
  // Looked up on each call rather than captured once.
  fetch: (request) => fetch(request),
});
api.use(refreshOn401);
