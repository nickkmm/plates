import { describe, expect, it } from "vitest";
import {
  customerDocumentText,
  eventText,
  orderCountText,
  orderExportHref,
  orderListSummary,
  orderQuery,
  type OrderFilters,
  plateCountText,
  plateFlags,
  receiptText,
} from "@/features/orders";
import { FULL_ORDER, orderPlate } from "@/features/orders/components/story-fixtures";
import { PRODUCTION_STATUS_LABELS } from "@/features/production";

const NONE: OrderFilters = { q: "", from: null, to: null, customer: "", company: null, paymentMethod: null, status: null };
const ALL: OrderFilters = {
  q: " ABC123 ",
  from: "2026-12-01",
  to: "2026-12-07",
  customer: "transitos ",
  company: 30,
  paymentMethod: "CRÉDITO",
  status: "ready",
};

describe("orderQuery", () => {
  it("maps every URL filter to the API parameter of the same meaning, status to production_status", () => {
    expect(orderQuery(ALL)).toEqual({
      from: "2026-12-01",
      to: "2026-12-07",
      customer: "transitos",
      company_id: "30",
      payment_method: "CRÉDITO",
      production_status: "ready",
      q: "ABC123",
    });
  });

  it("leaves empty values out", () => {
    expect(orderQuery(NONE)).toEqual({});
    expect(orderQuery({ ...NONE, q: "   ", paymentMethod: "EFECTIVO" })).toEqual({ payment_method: "EFECTIVO" });
  });
});

describe("orderExportHref", () => {
  it("is the export with the same filters as query parameters", () => {
    const url = new URL(orderExportHref(ALL), "http://plates.test");
    expect(url.pathname).toBe("/api/orders/export.xlsx");
    expect(Object.fromEntries(url.searchParams)).toEqual(orderQuery(ALL));
  });

  it("has no query string without filters", () => {
    expect(orderExportHref(NONE)).toBe("/api/orders/export.xlsx");
  });
});

describe("the counts", () => {
  it("use real plurals", () => {
    expect(orderCountText(1)).toBe("1 pedido");
    expect(orderCountText(0)).toBe("0 pedidos");
    expect(orderCountText(7)).toBe("7 pedidos");
    expect(plateCountText(1)).toBe("1 placa");
    expect(plateCountText(8)).toBe("8 placas");
  });

  it("say when the list stops at the API's 50 newest orders", () => {
    expect(orderListSummary(49)).toBe("49 pedidos");
    expect(orderListSummary(50)).toBe("Se muestran los 50 pedidos más recientes. Filtra o exporta para ver el resto.");
  });
});

describe("the panel's labels", () => {
  it("joins the parts of the document and the receipt that exist", () => {
    expect(customerDocumentText(FULL_ORDER.customer!)).toBe("NIT 900123456");
    expect(customerDocumentText({ ...FULL_ORDER.customer!, document_type: "CÉDULA", document_relation: "DUEÑO" })).toBe(
      "CÉDULA 900123456 (DUEÑO)",
    );
    expect(customerDocumentText({ ...FULL_ORDER.customer!, document_type: null, document_number: null })).toBe("");
    expect(receiptText(FULL_ORDER)).toBe("FACTURA FE-883");
    expect(receiptText({ ...FULL_ORDER, receipt_type: null })).toBe("FE-883");
  });

  it("says each status change with the Spanish labels", () => {
    expect(eventText(FULL_ORDER.events[0], PRODUCTION_STATUS_LABELS)).toBe("Pasó de Por realizar a En realización");
    expect(eventText({ ...FULL_ORDER.events[0], type: "undo", from_status: "ready", to_status: "in_progress" }, PRODUCTION_STATUS_LABELS)).toBe(
      "Volvió de Lista para entregar a En realización",
    );
  });

  it("lists a plate's flags as text", () => {
    expect(plateFlags(orderPlate(1))).toEqual([]);
    expect(
      plateFlags(orderPlate(1, { is_voided: true, is_plate_annulled: true, is_batch_replacement: true, is_possible_duplicate: true })),
    ).toEqual(["Anulada", "Placa anulada", "Reposición", "Posible duplicado"]);
  });
});
