import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar } from "@/components/filter-bar";

describe("FilterBar", () => {
  it("reports the search text and the clear action", () => {
    const onSearchChange = vi.fn();
    const onClear = vi.fn();
    render(
      <FilterBar search="" onSearchChange={onSearchChange} hasActiveFilters onClear={onClear} />,
    );

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar" }), {
      target: { value: "abc" },
    });
    expect(onSearchChange).toHaveBeenCalledWith("abc");

    fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("hides the clear button when no filter is active", () => {
    render(<FilterBar search="" onSearchChange={() => {}} onClear={() => {}} />);

    expect(screen.queryByRole("button", { name: "Limpiar filtros" })).not.toBeInTheDocument();
  });
});
