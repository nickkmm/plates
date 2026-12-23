import type { Order, OrderPlate, OrderSummary } from "@/features/orders/schemas";

// Orders for the stories and the tests.

export function summaryOrder(id: number, extra: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id,
    order_number: String(4100 + id),
    order_date: "2026-12-01",
    customer: "TRANSITOS SAS",
    company: null,
    cities: ["PALMIRA"],
    plate_count: 2,
    total: 130000,
    payment_method: "EFECTIVO",
    production_status: "pending",
    is_possible_duplicate: false,
    matched_plates: [],
    ...extra,
  };
}

export function orderPlate(id: number, extra: Partial<OrderPlate> = {}): OrderPlate {
  return {
    id,
    plate_type: "CARRO PARTICULAR",
    plate_number: "ABC123",
    plate_to: null,
    quantity: 1,
    city: "PALMIRA",
    reason: null,
    vehicle_brand: null,
    unit_price: 65000,
    is_voided: false,
    is_plate_annulled: false,
    is_batch_replacement: false,
    is_possible_duplicate: false,
    ownership_card_id: null,
    card_transit_license: null,
    ...extra,
  };
}

/** A delivered order with every section filled in. */
export const FULL_ORDER: Order = {
  id: 42,
  order_number: "4127",
  order_date: "2026-12-01",
  requested_by: "TRANSITOS SAS",
  receipt_type: "FACTURA",
  receipt_number: "FE-883",
  payment_method: "TRANSFERENCIA",
  tracking_number: "GU-12",
  client_order_number: "OC-77",
  delivery_date: "2026-12-04",
  payment_date: "2026-12-02",
  dispatched_by: "CARLOS",
  received_by: "PEDRO",
  notes: "Entregar en la portería.",
  is_voided: false,
  customer: {
    id: 7,
    name: "TRANSITOS SAS",
    type: "EMPRESA",
    document_type: "NIT",
    document_number: "900123456",
    document_relation: null,
    phone: "3001112233",
    email: "compras@transitos.co",
    address: "CALLE 10 # 20-30",
    neighborhood: "CENTRO",
    municipality: "PALMIRA",
    company: null,
    billing: { name: "TRANSITOS SAS", document_type: "NIT", document_number: "900123456" },
  },
  plates: [
    orderPlate(1),
    orderPlate(2, { plate_number: "XYZ98D", plate_type: "MOTO PARTICULAR", unit_price: null, is_possible_duplicate: true }),
    orderPlate(3, { plate_number: null, plate_type: "REMOLQUE", city: null, is_plate_annulled: true }),
    orderPlate(4, { plate_number: "R10001", plate_to: "R10005", plate_type: "REMOLQUE", quantity: 5, is_batch_replacement: true }),
  ],
  plate_count: 8,
  total: 390000,
  production_status: "delivered",
  events: [
    { type: "advance", from_status: "pending", to_status: "in_progress", username: "ana", created_at: "2026-12-02T14:05:00Z" },
    { type: "advance", from_status: "in_progress", to_status: "ready", username: "ana", created_at: "2026-12-03T16:40:00Z" },
    { type: "advance", from_status: "ready", to_status: "delivered", username: "luis", created_at: "2026-12-04T15:10:00Z" },
  ],
  delivery: {
    legacy: false,
    received_by_name: "PEDRO PEREZ",
    received_by_document: "1020304050",
    delivered_at: "2026-12-04T15:10:00Z",
    delivered_by: "luis",
    has_signature: true,
  },
  declarations: [{ id: 12, status: "approved" }],
};

export const VOIDED_ORDER: Order = {
  ...FULL_ORDER,
  is_voided: true,
  plates: FULL_ORDER.plates.map((plate) => ({ ...plate, is_voided: true })),
  total: 0,
  production_status: "pending",
  events: [],
  delivery: null,
  declarations: [],
};

export const NO_CUSTOMER_ORDER: Order = { ...VOIDED_ORDER, is_voided: false, customer: null, plates: [orderPlate(1)], plate_count: 1, total: 65000 };

export const LEGACY_DELIVERY_ORDER: Order = {
  ...FULL_ORDER,
  delivery: { legacy: true, received_by_name: null, received_by_document: null, delivered_at: null, delivered_by: null, has_signature: false },
  declarations: [{ id: 15, status: "pending_review" }],
};
