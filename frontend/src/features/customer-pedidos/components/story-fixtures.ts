import type {
  CustomerPedido,
  CustomerPedidoLine,
  CustomerPedidoSummary,
  PlateOrder,
} from "@/features/customer-pedidos/schemas";

export const STORY_PLATE_ORDER: PlateOrder = {
  id: 41,
  order_number: "4127",
  order_date: "2026-12-02",
  customer: "TRAMITES DEL VALLE",
  production_status: "in_progress",
};

export function storyLine(id: number, extra: Partial<CustomerPedidoLine> = {}): CustomerPedidoLine {
  return {
    id,
    line_type: "placa",
    plate_type: "CARRO PARTICULAR",
    plate_number: `HMF92${id}`,
    plate_to: null,
    quantity: 2,
    city: "PALMIRA",
    unit_price: 60000,
    estimated_value: 120000,
    other_orders: [],
    format_warnings: [],
    photos: { front: null, back: null },
    ...extra,
  };
}

export const RANGE_LINE = storyLine(2, {
  line_type: "rango",
  plate_type: "MOTO PARTICULAR",
  plate_number: "KWD10G",
  plate_to: "KWD19G",
  quantity: 10,
  city: "CALI",
  unit_price: 35000,
  estimated_value: 350000,
});

export const WARNED_LINE = storyLine(3, {
  plate_number: "HMF92",
  unit_price: null,
  estimated_value: null,
  format_warnings: ["La placa de CARRO PARTICULAR tiene 3 letras y 3 números, como ABC123."],
  other_orders: [STORY_PLATE_ORDER, { ...STORY_PLATE_ORDER, id: 52, order_number: "4188", customer: "MARIA LOPEZ" }],
});

export function storySummary(id: number, extra: Partial<CustomerPedidoSummary> = {}): CustomerPedidoSummary {
  return {
    id,
    number: `P-${String(id).padStart(4, "0")}`,
    state: "to_attend",
    customer: { id: 12, name: "TRAMITES DEL VALLE", document_type: "NIT", document_number: "900123456" },
    payment_method: "TRANSFERENCIA",
    line_count: 3,
    submitted_at: "2026-12-22T15:31:00",
    returned_at: null,
    return_note: null,
    attended_at: null,
    order: null,
    ...extra,
  };
}

export function storyPedido(id: number, extra: Partial<CustomerPedido> = {}): CustomerPedido {
  return {
    ...storySummary(id),
    lines: [storyLine(1), RANGE_LINE],
    estimated_total: 470000,
    missing_tariff: false,
    audit: { submitted: { at: "2026-12-22T15:31:00", by: "tramites.ana" }, returned: null, attended: null },
    ...extra,
  };
}

const RETURNED = {
  state: "returned",
  returned_at: "2026-12-22T17:05:00",
  return_note: "La placa HMF92 está incompleta.\nEscríbela con sus tres números.",
};

const ATTENDED = {
  state: "attended",
  attended_at: "2026-12-22T19:20:00",
  order: { id: 61, order_number: "4201" },
};

export const RETURNED_SUMMARY = storySummary(8, RETURNED);
export const ATTENDED_SUMMARY = storySummary(9, { ...ATTENDED, line_count: 1 });

export const RETURNED_PEDIDO = storyPedido(8, {
  ...RETURNED,
  audit: {
    submitted: { at: "2026-12-22T15:31:00", by: "tramites.ana" },
    returned: { at: "2026-12-22T17:05:00", by: "ana" },
    attended: null,
  },
});

export const ATTENDED_PEDIDO = storyPedido(9, {
  ...ATTENDED,
  audit: {
    submitted: { at: "2026-12-22T15:31:00", by: "tramites.ana" },
    returned: null,
    attended: { at: "2026-12-22T19:20:00", by: "ana" },
  },
});

export const WARNED_PEDIDO = storyPedido(10, {
  lines: [storyLine(1), WARNED_LINE],
  estimated_total: 120000,
  missing_tariff: true,
});
