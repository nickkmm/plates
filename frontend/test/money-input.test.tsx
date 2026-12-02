import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { MoneyInput } from "@/components/money-input";

function Field({ onChange }: { onChange: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <>
      <label htmlFor="price">Precio</label>
      <MoneyInput
        id="price"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </>
  );
}

describe("MoneyInput", () => {
  it("shows the thousands dots and reports the number", () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    const input = screen.getByLabelText("Precio");

    fireEvent.change(input, { target: { value: "130000" } });

    expect(input).toHaveValue("130.000");
    expect(onChange).toHaveBeenLastCalledWith(130000);
  });

  it("shows a value as 130.000", () => {
    render(<MoneyInput aria-label="Precio" value={130000} onChange={() => {}} />);

    expect(screen.getByLabelText("Precio")).toHaveValue("130.000");
  });

  it("ignores what is not a digit and reports empty as null", () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    const input = screen.getByLabelText("Precio");

    fireEvent.change(input, { target: { value: "12a" } });
    expect(input).toHaveValue("12");
    expect(onChange).toHaveBeenLastCalledWith(12);

    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("keeps the caret on the same digit", () => {
    render(<Field onChange={() => {}} />);
    const input = screen.getByLabelText("Precio") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "13000" } });

    // A 5 typed after "1" of "13.000": the caret was after the 5.
    input.value = "153.000";
    input.setSelectionRange(2, 2);
    fireEvent.change(input);

    expect(input).toHaveValue("153.000");
    expect(input.selectionStart).toBe(2);
  });
});
