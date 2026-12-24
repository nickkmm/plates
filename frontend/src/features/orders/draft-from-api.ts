import { CUSTOMER_TYPES, DOCUMENT_RELATIONS, DOCUMENT_TYPES } from "@/features/customers";
import {
  createLine,
  type CustomerFields,
  type DraftCustomer,
  type DraftLine,
  type DraftSource,
  type OrderDraft,
} from "@/features/orders/draft-schema";
import { checksPlateFormat, requiresCity, suggestCity } from "@/features/orders/line-rules";
import { type ApiOrderDraft, REASONS, RECEIPT_TYPES } from "@/features/orders/schemas";
import { PAYMENT_METHODS, PLATE_TYPES } from "@/lib/plate-values";
import { lineKey } from "@/features/orders/validate-draft";
import { normalizePlate } from "@/lib/format";

/** The draft to load, the notices its fields show, and the ones no field on screen owns. */
export type LoadedDraft<Source extends DraftSource = DraftSource> = {
  draft: OrderDraft & { source: Source };
  notices: Record<string, string>;
  unplaced: string[];
};

// A value of a closed vocabulary, or "" for anything else.
function oneOf<const Values extends readonly string[]>(values: Values, value: string | null): Values[number] | "" {
  return values.find((item) => item === value) ?? "";
}

const text = (value: string | null) => value ?? "";

function customerOf(api: ApiOrderDraft): DraftCustomer {
  const { customer } = api;
  const fields: CustomerFields = {
    type: oneOf(CUSTOMER_TYPES, customer.type),
    document_type: oneOf(DOCUMENT_TYPES, customer.document_type),
    document_number: text(customer.document_number),
    document_relation: oneOf(DOCUMENT_RELATIONS, customer.document_relation),
    phone: text(customer.phone),
    email: text(customer.email),
    address: text(customer.address),
    neighborhood: text(customer.neighborhood),
    municipality: text(customer.municipality),
  };
  const name = text(api.header.requested_by).trim();
  // The stored customer's values win over these: they only fill its gaps.
  if (api.customer_id !== null) return { kind: "existing", id: api.customer_id, name, fields };
  if (name) return { kind: "new", name, parent: null, fields };
  return { kind: "none", name: "", fields };
}

// A plate as if typed; a blank city follows the screen's own rule. The price
// is left to the current tariff.
function lineOf(line: ApiOrderDraft["lines"][number], id: number): DraftLine {
  const plate = (value: string | null) =>
    checksPlateFormat(line.line_type) ? normalizePlate(text(value)) : text(value);
  const city = text(line.city).trim();
  const next: DraftLine = {
    ...createLine(id),
    line_type: line.line_type,
    plate_type: oneOf(PLATE_TYPES, line.plate_type),
    plate_number: plate(line.plate_number),
    plate_to: plate(line.plate_to),
    quantity: String(line.quantity),
    city,
    city_suggested: false,
    reason: oneOf(REASONS, line.reason),
    vehicle_brand: text(line.vehicle_brand),
  };
  return requiresCity(next.line_type) ? suggestCity(next) : next;
}

// "lines.0.city" names the position in the draft; line ids start at 1.
function localKey(key: string): string {
  const [, index, field] = /^lines\.(\d+)\.(\w+)$/.exec(key) ?? [];
  return index === undefined ? key : lineKey(Number(index) + 1, field);
}

const FIELDS_WITH_NOTICES = new Set(["order_number", "order_date", "payment_method", "requested_by"]);

// Only these fields show a notice; a line's city only while its type takes one.
function hasField(key: string, lines: readonly DraftLine[]): boolean {
  if (FIELDS_WITH_NOTICES.has(key)) return true;
  const [, id, field] = /^lines\.(\d+)\.(\w+)$/.exec(key) ?? [];
  const line = lines.find((item) => String(item.id) === id);
  if (!line) return false;
  return field === "plate_type" || (field === "city" && requiresCity(line.line_type));
}

/**
 * POST /api/order-drafts' answer as the form's draft. A file's missing date
 * stays blank, so it is asked for; a declaration's order is dated today.
 */
export function draftFromApi<Source extends DraftSource>(api: ApiOrderDraft, source: Source): LoadedDraft<Source> {
  const { header } = api;
  const apiLines = api.lines.length > 0 ? api.lines : null;
  const lines = apiLines ? apiLines.map((line, index) => lineOf(line, index + 1)) : [createLine(1)];
  const draft: OrderDraft & { source: Source } = {
    source,
    header: {
      order_number: text(header.order_number),
      order_date: source.kind === "file" ? text(header.order_date) : null,
      payment_method: oneOf(PAYMENT_METHODS, header.payment_method),
      receipt_type: oneOf(RECEIPT_TYPES, header.receipt_type),
      receipt_number: text(header.receipt_number),
      tracking_number: text(header.tracking_number),
      client_order_number: text(header.client_order_number),
      delivery_date: text(header.delivery_date),
      payment_date: text(header.payment_date),
      dispatched_by: text(header.dispatched_by),
      received_by: text(header.received_by),
      notes: text(header.notes),
    },
    customer: customerOf(api),
    lines,
    next_line_id: lines.length + 1,
  };

  const notices: Record<string, string> = {};
  const unplaced: string[] = [];
  for (const notice of api.notices) {
    const key = notice.field === null ? null : localKey(notice.field);
    if (key !== null && hasField(key, lines) && !(key in notices)) notices[key] = notice.message;
    else unplaced.push(notice.message);
  }
  return { draft, notices, unplaced };
}
