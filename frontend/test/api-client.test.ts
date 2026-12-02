import type { Client } from "openapi-fetch";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import { redirectToLogin, safeNextPath } from "@/lib/api/login-redirect";

vi.mock("@/lib/api/login-redirect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/login-redirect")>()),
  redirectToLogin: vi.fn(),
}));

type Handler = (request: Request) => Response | Promise<Response>;

const ME = { user: { id: 1, username: "ana" }, permissions: ["orders.view"] };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const unauthorized = () =>
  json(401, { error: { code: "not_authenticated", message: "Inicia sesión para continuar." } });

// Every call the client makes, as a Request, so the tests can count them.
let calls: Request[];

function mockFetch(handler: Handler) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(
        input instanceof Request ? input : new URL(String(input), window.location.origin),
        init,
      );
      calls.push(request.clone());
      return handler(request);
    }),
  );
}

const path = (request: Request) => new URL(request.url).pathname;
const callsTo = (pathname: string) => calls.filter((request) => path(request) === pathname);

beforeEach(() => {
  window.history.pushState({}, "", "/records?page=2");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(redirectToLogin).mockClear();
});

describe("browser API client", () => {
  it("sends X-Requested-With on a POST and on a GET", async () => {
    mockFetch(() => json(200, ME));

    await api.POST("/api/auth/logout");
    await api.GET("/api/auth/me");

    expect(calls.map((request) => request.method)).toEqual(["POST", "GET"]);
    for (const request of calls) {
      expect(request.headers.get("X-Requested-With")).toBe("XMLHttpRequest");
    }
  });

  it("refreshes once for three parallel 401s and retries all of them", async () => {
    let refreshed = false;
    mockFetch(async (request) => {
      if (path(request) === "/api/auth/refresh") {
        // Slow enough for the three 401s to arrive while it runs.
        await new Promise((resolve) => setTimeout(resolve, 20));
        refreshed = true;
        return json(200, ME);
      }
      return refreshed ? json(200, ME) : unauthorized();
    });

    const results = await Promise.all([
      api.GET("/api/auth/me"),
      api.GET("/api/auth/me"),
      api.GET("/api/auth/me"),
    ]);

    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
    const refresh = callsTo("/api/auth/refresh")[0];
    expect(refresh.method).toBe("POST");
    expect(refresh.headers.get("X-Requested-With")).toBe("XMLHttpRequest");
    expect(callsTo("/api/auth/me")).toHaveLength(6);
    for (const result of results) {
      expect(result.data).toEqual(ME);
    }
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it("retries once after a refresh and returns the retry's data", async () => {
    let meCalls = 0;
    mockFetch((request) => {
      if (path(request) === "/api/auth/refresh") return json(200, ME);
      meCalls += 1;
      return meCalls === 1 ? unauthorized() : json(200, ME);
    });

    const { data } = await api.GET("/api/auth/me");

    expect(data).toEqual(ME);
    expect(callsTo("/api/auth/me")).toHaveLength(2);
    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
  });

  it("returns a second 401 as is, without a second refresh", async () => {
    mockFetch((request) =>
      path(request) === "/api/auth/refresh" ? json(200, ME) : unauthorized(),
    );

    const result = await api.GET("/api/auth/me");

    expect(result.response.status).toBe(401);
    expect(callsTo("/api/auth/me")).toHaveLength(2);
    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
    expect(() => unwrap(result)).toThrow(ApiError);
  });

  it("starts a new refresh for a later expiry", async () => {
    let meCalls = 0;
    mockFetch((request) => {
      if (path(request) === "/api/auth/refresh") return json(200, ME);
      meCalls += 1;
      return meCalls % 2 === 1 ? unauthorized() : json(200, ME);
    });

    await api.GET("/api/auth/me");
    await api.GET("/api/auth/me");

    expect(callsTo("/api/auth/refresh")).toHaveLength(2);
  });

  it("retries a POST with its original body", async () => {
    // Only auth endpoints exist in the schema today; a stand-in path shows the
    // body survives the retry.
    type TestPaths = {
      "/api/orders": {
        post: {
          requestBody: { content: { "application/json": { note: string } } };
          responses: { 200: { content: { "application/json": { ok: boolean } } } };
        };
      };
    };
    const client = api as unknown as Client<TestPaths>;
    let orderCalls = 0;
    mockFetch((request) => {
      if (path(request) === "/api/auth/refresh") return json(200, ME);
      orderCalls += 1;
      return orderCalls === 1 ? unauthorized() : json(200, { ok: true });
    });

    const { data } = await client.POST("/api/orders", { body: { note: "urgente" } });

    expect(data).toEqual({ ok: true });
    const orders = callsTo("/api/orders");
    expect(orders).toHaveLength(2);
    expect(orders[1].method).toBe("POST");
    expect(orders[1].headers.get("X-Requested-With")).toBe("XMLHttpRequest");
    expect(await orders[1].json()).toEqual({ note: "urgente" });
  });

  it.each([
    ["POST", "/api/auth/refresh"],
    ["POST", "/api/auth/login"],
    ["POST", "/api/auth/logout"],
  ] as const)("never refreshes on a 401 from %s %s", async (_method, pathname) => {
    mockFetch(() => unauthorized());

    const result =
      pathname === "/api/auth/login"
        ? await api.POST(pathname, { body: { username: "ana", password: "x" } })
        : await api.POST(pathname);

    expect(result.response.status).toBe(401);
    expect(calls).toHaveLength(1);
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it("redirects once to /login with the current path when the refresh fails", async () => {
    mockFetch(() => unauthorized());

    const results = await Promise.all([api.GET("/api/auth/me"), api.GET("/api/auth/me")]);

    expect(callsTo("/api/auth/refresh")).toHaveLength(1);
    expect(redirectToLogin).toHaveBeenCalledTimes(1);
    expect(redirectToLogin).toHaveBeenCalledWith("/login?next=%2Frecords%3Fpage%3D2");
    for (const result of results) {
      expect(result.response.status).toBe(401);
      expect(() => unwrap(result)).toThrow(
        expect.objectContaining({ status: 401, code: "not_authenticated" }),
      );
    }
  });

  it("does not redirect when already on /login", async () => {
    window.history.pushState({}, "", "/login?next=%2F");
    mockFetch(() => unauthorized());

    await api.GET("/api/auth/me");

    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it("surfaces a network failure of the refresh as the network error, without redirecting", async () => {
    mockFetch((request) => {
      if (path(request) === "/api/auth/refresh") throw new TypeError("Failed to fetch");
      return unauthorized();
    });

    await expect(api.GET("/api/auth/me")).rejects.toMatchObject({
      status: 0,
      code: "network_error",
    });
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it("maps a rejected fetch to the network ApiError", async () => {
    mockFetch(() => {
      throw new TypeError("Failed to fetch");
    });

    const error = await api.GET("/api/auth/me").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      code: "network_error",
      message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
    });
  });
});

describe("safeNextPath", () => {
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "", "/\t/evil.com", "records"])(
    "returns / for %j",
    (value) => {
      expect(safeNextPath(value)).toBe("/");
    },
  );

  it("keeps a same-origin path with its query", () => {
    expect(safeNextPath("/records?page=2")).toBe("/records?page=2");
  });
});
