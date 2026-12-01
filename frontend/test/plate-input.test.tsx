import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlateInput } from "@/components/plate-input";

describe("PlateInput", () => {
  it.each(["abc 123", "abc-123", " ABC123 "])("reports %j as ABC123", (typed) => {
    const onChange = vi.fn();
    render(<PlateInput aria-label="Placa" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Placa"), { target: { value: typed } });

    expect(onChange).toHaveBeenCalledWith("ABC123");
  });

  it("shows the validation message under the field", () => {
    render(
      <PlateInput
        aria-label="Placa"
        value="AB1"
        onChange={() => {}}
        validate={(value) => (value.length < 6 ? "La placa tiene 6 caracteres." : null)}
      />,
    );
    const input = screen.getByLabelText("Placa");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("La placa tiene 6 caracteres.");
  });

  it("draws a valid value as a plate", () => {
    render(<PlateInput aria-label="Placa" value="ABC123" onChange={() => {}} plateType="X" validate={() => null} />);

    expect(screen.getByLabelText("Placa")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByTitle("X")).toHaveTextContent("ABC123");
  });
});
