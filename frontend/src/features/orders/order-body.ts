import type { Customer } from "@/features/customers";
import { customerValues } from "@/features/orders/customer-rules";
import type { DraftLine, OrderDraft } from "@/features/orders/draft-schema";
import { isLinked, linkIds } from "@/features/orders/draft-links";
import { takesPlate, takesRangeEnd } from "@/features/orders/line-rules";
import type { OrderCreate } from "@/features/orders/schemas";
import { parseQuantity, shownPrice, type Tariffs } from "@/features/orders/totals";

/** What the user confirmed in the dialogs of this save; never stored. */
export type Confirmations = Partial<
  Pick<OrderCreate, "confirm_new_customer" | "confirm_order_duplicate" | "confirm_duplicate" | "replace">
>;

type BodyContext = { today: string; stored: Customer | null; tariffs: Tariffs; assignsNumber?: boolean };

function textOrNull(value: string): string | null {
  return value.trim() || null;
}

function lineBody(line: DraftLine, tariffs: Tariffs): OrderCreate["lines"][number] {
  return {
    line_type: line.line_type,
    plate_type: line.plate_type,
    plate_number: takesPlate(line.line_type) ? textOrNull(line.plate_number) : null,
    plate_to: takesRangeEnd(line.line_type) ? textOrNull(line.plate_to) : null,
    quantity: parseQuantity(line.quantity) ?? 0,
    city: textOrNull(line.city),
    reason: textOrNull(line.reason),
    vehicle_brand: textOrNull(line.vehicle_brand),
    unit_price: shownPrice(line, tariffs),
  };
}

// The POST /api/orders body of a valid draft. The stored customer's values go
// too: the API requires the document even when it already has it.
export function toOrderBody(draft: OrderDraft, context: BodyContext, confirmations: Confirmations = {}): OrderCreate {
  const { header, customer } = draft;
  const { values } = customerValues(customer.fields, context.stored);
  return {
    order_number: context.assignsNumber ? null : header.order_number.trim(),
    order_date: header.order_date ?? context.today,
    requested_by: (context.stored?.name ?? customer.name).trim(),
    payment_method: textOrNull(header.payment_method),
    receipt_type: textOrNull(header.receipt_type),
    receipt_number: textOrNull(header.receipt_number),
    tracking_number: textOrNull(header.tracking_number),
    client_order_number: textOrNull(header.client_order_number),
    delivery_date: textOrNull(header.delivery_date),
    payment_date: textOrNull(header.payment_date),
    dispatched_by: textOrNull(header.dispatched_by),
    received_by: textOrNull(header.received_by),
    notes: textOrNull(header.notes),
    customer: {
      type: textOrNull(values.type),
      document_type: textOrNull(values.document_type),
      document_number: textOrNull(values.document_number),
      document_relation: textOrNull(values.document_relation),
      phone: textOrNull(values.phone),
      email: textOrNull(values.email),
      address: textOrNull(values.address),
      neighborhood: textOrNull(values.neighborhood),
      municipality: textOrNull(values.municipality),
      parent_customer_id: customer.kind === "new" ? (customer.parent?.id ?? null) : null,
    },
    lines: draft.lines.map((line) => lineBody(line, context.tariffs)),
    ...linkIds(isLinked(draft.source) ? draft.source : null),
    confirm_new_customer: confirmations.confirm_new_customer ?? false,
    confirm_order_duplicate: confirmations.confirm_order_duplicate ?? false,
    confirm_duplicate: confirmations.confirm_duplicate ?? false,
    replace: confirmations.replace ?? false,
  };
}
