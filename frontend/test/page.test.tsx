import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import { Providers } from "@/app/providers";

describe("placeholder page", () => {
  it("renders inside the app providers", () => {
    render(
      <Providers>
        <Home />
      </Providers>,
    );

    expect(screen.getByRole("heading", { name: "INGSE Placas" })).toBeInTheDocument();
    expect(screen.getByText("La nueva interfaz está en construcción.")).toBeInTheDocument();
  });
});
