import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlateLookupResults } from "@/features/orders/components/plate-lookup-results";
import { plateLookupSummary } from "@/features/orders/schemas";

const ORDER = { id: 42, order_number: "4127", order_date: "2026-12-01", customer: "TRANSITOS SAS", production_status: "delivered" };

describe("plateLookupSummary", () => {
  it("says the count and the file, with real plurals", () => {
    expect(plateLookupSummary(0, "pedido-4130.pdf")).toBe("Se revisaron 0 placas de pedido-4130.pdf.");
    expect(plateLookupSummary(1, "pedido-4130.pdf")).toBe("Se revisó 1 placa de pedido-4130.pdf.");
    expect(plateLookupSummary(3, "pedido-4130.pdf")).toBe("Se revisaron 3 placas de pedido-4130.pdf.");
  });
});

describe("PlateLookupResults", () => {
  it("shows each order of a plate with its badge, and Sin pedido for a plate in none", () => {
    const onOpenOrder = vi.fn();
    render(
      <PlateLookupResults
        fileName="pedido-4130.pdf"
        items={[
          { plate_number: "ABC123", orders: [ORDER, { ...ORDER, id: 43, order_number: "4128", customer: "MARIA LOPEZ", production_status: "ready" }] },
          { plate_number: "HMF922", orders: [] },
        ]}
        onOpenOrder={onOpenOrder}
      />,
    );
    expect(screen.getByText("Se revisaron 2 placas de pedido-4130.pdf.")).toBeInTheDocument();
    const rows = within(screen.getByRole("table", { name: "Placas del archivo" })).getAllByRole("row");
    // The header, two order rows for ABC123 and one row for HMF922.
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent("ABC123");
    expect(within(rows[1]).getByRole("button")).toHaveTextContent("Pedido 4127");
    expect(rows[1]).toHaveTextContent("01/12/2026 · TRANSITOS SAS");
    expect(rows[1]).toHaveTextContent("Entregada");
    expect(within(rows[2]).getByRole("button")).toHaveTextContent("Pedido 4128");
    expect(rows[2]).toHaveTextContent("01/12/2026 · MARIA LOPEZ");
    expect(rows[3]).toHaveTextContent("HMF922");
    expect(rows[3]).toHaveTextContent("Sin pedido");
    expect(within(rows[3]).queryByRole("button")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Pedido 4128" }));
    expect(onOpenOrder).toHaveBeenCalledWith(43);
  });

  it("says the file has no plates in place of the table", () => {
    render(<PlateLookupResults fileName="vacio.pdf" items={[]} onOpenOrder={vi.fn()} />);
    expect(screen.getByText("El archivo no tiene placas para revisar. Sube otro pedido.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
