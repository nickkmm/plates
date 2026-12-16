import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { SuggestInput } from "@/components/suggest-input";

function Example({ onKeyDown }: { onKeyDown?: (handled: boolean) => void }) {
  const [value, setValue] = useState("");
  return (
    <SuggestInput
      aria-label="Ciudad"
      listLabel="Ciudades"
      suggestions={["CALI", "BOGOTÁ", "CANDELARIA"]}
      value={value}
      onChange={setValue}
      onKeyDown={(event) => onKeyDown?.(event.defaultPrevented)}
    />
  );
}

const field = () => screen.getByRole("combobox", { name: "Ciudad" });
const options = () => screen.queryAllByRole("option").map((option) => option.textContent);

describe("SuggestInput", () => {
  it("suggests without accents and keeps any free text", () => {
    render(<Example />);
    expect(options()).toEqual([]);
    fireEvent.change(field(), { target: { value: "bogota" } });
    expect(options()).toEqual(["BOGOTÁ"]);
    fireEvent.change(field(), { target: { value: "Buga" } });
    expect(options()).toEqual([]);
    expect(field()).toHaveValue("Buga");
  });

  it("picks the active option with Enter, and leaves Enter alone otherwise", () => {
    const handled = vi.fn();
    render(<Example onKeyDown={handled} />);
    fireEvent.change(field(), { target: { value: "ca" } });
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(field()).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "CALI" }).id);
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(field()).toHaveValue("CALI");
    expect(handled).toHaveBeenLastCalledWith(true);
    expect(options()).toEqual([]);
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(handled).toHaveBeenLastCalledWith(false);
  });

  it("closes with Escape and when focus leaves", () => {
    render(<Example />);
    fireEvent.click(field());
    expect(options()).toHaveLength(3);
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(options()).toEqual([]);
    fireEvent.click(field());
    fireEvent.blur(field());
    expect(options()).toEqual([]);
  });
});
