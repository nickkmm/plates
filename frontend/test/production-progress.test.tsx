import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductionProgress } from "@/features/production";

describe("ProductionProgress", () => {
  it.each([
    ["pending", "Por realizar", 1],
    ["in_progress", "En realización", 2],
    ["ready", "Lista para entregar", 3],
    ["delivered", "Entregada", 4],
  ])("says the label and step of %s", (status, label, step) => {
    const { container } = render(<ProductionProgress status={status} />);

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container).toHaveTextContent(`${label}, paso ${step} de 4`);
    expect(container.querySelectorAll("svg")).toHaveLength(1);
  });

  it("shows an unknown status as it came, without a step", () => {
    const { container } = render(<ProductionProgress status="archived" />);

    expect(container).toHaveTextContent(/^archived$/);
  });
});
