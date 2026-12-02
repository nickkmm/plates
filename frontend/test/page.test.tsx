import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { Providers } from "@/app/providers";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("placeholder page", () => {
  it("renders inside the app providers", () => {
    // The session provider asks /api/auth/me.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ user: { id: 1, username: "ana" }, permissions: [] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    render(
      <Providers>
        <Home />
      </Providers>,
    );

    expect(screen.getByRole("heading", { name: "INGSE Placas" })).toBeInTheDocument();
    expect(screen.getByText("La nueva interfaz está en construcción.")).toBeInTheDocument();
  });
});
