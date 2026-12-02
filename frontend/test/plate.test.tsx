import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Plate } from "@/components/plate";

describe("Plate", () => {
  it("reads the number and the type, with the type as tooltip", () => {
    render(<Plate number="ABC123" type="CARRO PARTICULAR" />);

    const plate = screen.getByTitle("CARRO PARTICULAR");
    expect(plate).toHaveTextContent("ABC123, CARRO PARTICULAR");
    expect(plate).toHaveClass("bg-plate-particular");
  });

  it("formats the number with formatPlate", () => {
    render(<Plate number="  abc   123 " type="REMOLQUE" />);

    const plate = screen.getByTitle("REMOLQUE");
    expect(plate).toHaveTextContent("ABC 123, REMOLQUE");
    expect(plate).toHaveClass("bg-plate-trailer");
  });
});
