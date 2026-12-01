import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Can, SessionProvider, usePermission, useSession } from "@/lib/auth";

function renderWithSession(ui: React.ReactNode) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{ui}</SessionProvider>
    </QueryClientProvider>,
  );
}

function mockMe(permissions: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ user: { id: 1, username: "ana" }, permissions }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
}

function SessionStatus() {
  const session = useSession();
  return <p>{session.status === "authenticated" ? session.user.username : session.status}</p>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("session helpers", () => {
  it("throw outside SessionProvider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useSession())).toThrow(/SessionProvider/);
    expect(() => renderHook(() => usePermission("x"))).toThrow(/SessionProvider/);
    expect(() => render(<Can permission="x">secreto</Can>)).toThrow(/SessionProvider/);
    vi.mocked(console.error).mockRestore();
  });

  it("loads the user from /api/auth/me", async () => {
    mockMe(["x"]);

    renderWithSession(<SessionStatus />);

    expect(await screen.findByText("ana")).toBeInTheDocument();
  });

  it("reports an unauthenticated session on a 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: "not_authenticated", message: "Inicia sesión." } }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );
    // The refresh fails too; the redirect is not under test here.
    window.history.pushState({}, "", "/login");

    renderWithSession(<SessionStatus />);

    expect(await screen.findByText("unauthenticated")).toBeInTheDocument();
    window.history.pushState({}, "", "/");
  });
});

describe("<Can>", () => {
  it("renders nothing while /me is loading", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));

    renderWithSession(
      <>
        <SessionStatus />
        <Can permission="x">secreto</Can>
      </>,
    );

    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByText("secreto")).not.toBeInTheDocument();
  });

  it("renders nothing without the permission", async () => {
    mockMe(["y"]);

    renderWithSession(
      <>
        <SessionStatus />
        <Can permission="x">secreto</Can>
      </>,
    );

    expect(await screen.findByText("ana")).toBeInTheDocument();
    expect(screen.queryByText("secreto")).not.toBeInTheDocument();
  });

  it("renders its children with the permission", async () => {
    mockMe(["x"]);

    renderWithSession(<Can permission="x">secreto</Can>);

    expect(await screen.findByText("secreto")).toBeInTheDocument();
  });
});
