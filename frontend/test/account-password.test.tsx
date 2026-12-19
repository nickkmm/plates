import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/toaster";
import { PasswordChangeScreen } from "@/features/account";
import { SessionProvider } from "@/lib/auth";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let changes: unknown[];
let me: { must_change_password: boolean; customer: { id: number; name: string } | null };
let assign: ReturnType<typeof vi.fn>;

function mockApi(answer: () => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      const path = new URL(request.url).pathname;
      if (path === "/api/auth/me") return json(200, { user: { id: 5, username: "gestor.ana" }, permissions: [], ...me });
      if (path === "/api/auth/me/password") {
        changes.push(await request.json());
        return answer();
      }
      throw new Error(`unexpected request to ${path}`);
    }),
  );
}

function renderScreen() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SessionProvider>
        <PasswordChangeScreen />
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText("Contraseña actual"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Repite la nueva contraseña"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
}

beforeEach(() => {
  changes = [];
  me = { must_change_password: true, customer: { id: 7, name: "TRAMITES ANA" } };
  router.replace.mockClear();
  assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("/account/password", () => {
  it("refuses a mismatched confirmation without a request", async () => {
    mockApi(() => json(200, {}));
    renderScreen();
    await screen.findByRole("heading", { name: "Cambia tu contraseña" });
    fill("vieja", "nuevaclave123", "otraclave123");

    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(changes).toEqual([]);
  });

  it("puts a wrong current password under its field, cleared and focused", async () => {
    mockApi(() =>
      json(400, {
        error: { code: "invalid_fields", message: "Revisa.", fields: { current_password: "La contraseña actual no es correcta." } },
      }),
    );
    renderScreen();
    await screen.findByRole("heading", { name: "Cambia tu contraseña" });
    fill("mala", "nuevaclave123", "nuevaclave123");

    const current = screen.getByLabelText("Contraseña actual");
    await waitFor(() => expect(current).toHaveAccessibleDescription("La contraseña actual no es correcta."));
    expect(current).toHaveValue("");
    await waitFor(() => expect(current).toHaveFocus());
    expect(screen.getByLabelText("Nueva contraseña")).toHaveValue("nuevaclave123");
    expect(changes).toEqual([{ current_password: "mala", new_password: "nuevaclave123" }]);
  });

  it("goes to the portal after the change", async () => {
    mockApi(() => {
      me = { ...me, must_change_password: false };
      return json(200, { user: { id: 5, username: "gestor.ana", roles: [] }, permissions: [] });
    });
    renderScreen();
    await screen.findByRole("heading", { name: "Cambia tu contraseña" });
    fill("vieja", "nuevaclave123", "nuevaclave123");

    await waitFor(() => expect(assign).toHaveBeenCalledWith("/portal"));
    expect(await screen.findByText("Contraseña cambiada")).toBeInTheDocument();
  });

  it("sends a user with no pending change to their home", async () => {
    me = { must_change_password: false, customer: null };
    mockApi(() => json(200, {}));
    renderScreen();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(screen.queryByRole("heading", { name: "Cambia tu contraseña" })).not.toBeInTheDocument();
  });
});
