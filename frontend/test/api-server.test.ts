// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { getServerApi } from "@/lib/api/server";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [
      { name: "access_token", value: "abc" },
      { name: "theme", value: "dark" },
    ],
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getServerApi", () => {
  it("sends the incoming cookies to API_INTERNAL_URL", async () => {
    vi.stubEnv("API_INTERNAL_URL", "http://web:8000/");
    const fetchMock = vi.fn<(request: Request) => Promise<Response>>(
      async () =>
        new Response(JSON.stringify({ user: { id: 1, username: "ana" }, permissions: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const api = await getServerApi();
    const { data } = await api.GET("/api/auth/me");

    expect(data).toEqual({ user: { id: 1, username: "ana" }, permissions: [] });
    const request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe("http://web:8000/api/auth/me");
    expect(request.headers.get("Cookie")).toBe("access_token=abc; theme=dark");
    expect(request.headers.get("X-Requested-With")).toBe("XMLHttpRequest");
  });

  it("does not refresh on a 401", async () => {
    vi.stubEnv("API_INTERNAL_URL", "http://web:8000");
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { code: "not_authenticated", message: "Inicia sesión." } }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await (await getServerApi()).GET("/api/auth/me");

    expect(result.response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when API_INTERNAL_URL is unset", async () => {
    vi.stubEnv("API_INTERNAL_URL", "");

    await expect(getServerApi()).rejects.toThrow(/API_INTERNAL_URL/);
  });
});
