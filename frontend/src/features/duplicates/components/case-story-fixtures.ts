import type { CaseCustomer, CaseOrder, ReviewCase } from "@/features/duplicates/cases";

export function storyOrder(id: number, extra: Partial<CaseOrder> = {}): CaseOrder {
  return {
    id,
    order_number: "6901",
    order_date: "2026-12-04",
    customer: "TRANSITOS SAS",
    plates: [
      { id: id * 10, plate_type: "CARRO PARTICULAR", plate_number: "HMF922", plate_to: null, quantity: 2, city: "PALMIRA", is_voided: false },
      { id: id * 10 + 1, plate_type: "MOTO PARTICULAR", plate_number: "ABC12D", plate_to: "ABC20D", quantity: 9, city: "COLOMBIA", is_voided: false },
    ],
    ...extra,
  };
}

export function storyCustomer(id: number, extra: Partial<CaseCustomer> = {}): CaseCustomer {
  return {
    id,
    name: `CLIENTE ${id}`,
    type: "CLIENTE",
    document_type: "CÉDULA",
    document_number: "1000000001",
    phone: "3000000001",
    email: null,
    municipality: "PALMIRA",
    company: null,
    order_count: 3,
    last_order_date: "2026-12-04",
    ...extra,
  };
}

function storyCase(extra: Partial<ReviewCase> & Pick<ReviewCase, "key" | "kind" | "value">): ReviewCase {
  return { fingerprint: "1", hint: null, is_postponed: false, plate_id: null, orders: [], customers: [], ...extra };
}

export const INVALID_NUMBER = storyCase({
  key: "invalid_order_number:1",
  kind: "invalid_order_number",
  value: "//",
  hint: "Tiene las mismas placas que el pedido 6890.",
  orders: [storyOrder(1, { order_number: "//" })],
});

export const REPEATED_NUMBER = storyCase({
  key: "repeated_order_number:6901",
  kind: "repeated_order_number",
  value: "6901",
  is_postponed: true,
  orders: [storyOrder(1), storyOrder(2, { customer: "OTRO CLIENTE", plates: [] })],
});

export const UNKNOWN_CITY = storyCase({
  key: "unknown_city:10",
  kind: "unknown_city",
  value: "PALM",
  plate_id: 10,
  orders: [storyOrder(1)],
});

export const PLATE_QUANTITY = storyCase({
  key: "plate_quantity:10",
  kind: "plate_quantity",
  value: "1",
  hint: "En la ciudad decía 2.",
  plate_id: 10,
  orders: [storyOrder(1)],
});

export const SHARED_DOCUMENT = storyCase({
  key: "shared_document:1",
  kind: "shared_document",
  value: "1000000001",
  customers: [storyCustomer(1), storyCustomer(2, { phone: "3000000002", order_count: 1 })],
});

export const INVALID_PHONE = storyCase({
  key: "invalid_phone:3",
  kind: "invalid_phone",
  value: "30012",
  customers: [storyCustomer(3, { phone: "30012" })],
});

export const STORY_CASES = [INVALID_NUMBER, UNKNOWN_CITY, PLATE_QUANTITY, SHARED_DOCUMENT, INVALID_PHONE, REPEATED_NUMBER];
