import { z } from "zod";
import { type Customer, EMAIL_INVALID_MESSAGE } from "@/features/customers";
import { customerValues, usesCompanyDocument } from "@/features/orders/customer-rules";
import { type DraftLine, type OrderDraft, orderDraftSchema } from "@/features/orders/draft-schema";
import { checksPlateFormat, requiresCity, takesPlate, takesRangeEnd, validatePlate } from "@/features/orders/line-rules";
import { parseQuantity } from "@/features/orders/totals";
import { formatDate } from "@/lib/format";

/** One message per bad field, in the order the fields have on the screen. */
export type DraftErrors = Readonly<Record<string, string>>;

export type ValidationContext = {
  /** Today in Bogota: the date of an order whose date nobody changed. */
  today: string;
  /** The selected customer as stored; null while it loads or for a new one. */
  stored: Customer | null;
  assignsNumber?: boolean;
};

/** The error key of a line's field: by line id, so it follows the line when others are removed. */
export function lineKey(id: number, field: string): string {
  return `lines.${id}.${field}`;
}

// The messages of app/orders/service.py where it has one.
const NAME_HAS_DIGITS = "'Solicitado por' no debería contener números (parece una placa). Revisa ese campo.";

type Report = (key: string, message: string) => void;

function checkHeader({ header }: OrderDraft, { today, assignsNumber }: ValidationContext, report: Report) {
  if (!assignsNumber && !header.order_number.trim()) report("order_number", "Escribe el número del pedido.");
  const date = header.order_date ?? today;
  if (!date) report("order_date", "Elige la fecha del pedido.");
  else if (date > today) report("order_date", `La fecha ${formatDate(date)} es futura. Corrige la fecha.`);
  if (!header.payment_method) report("payment_method", "Elige una forma de pago.");
}

function checkCustomer({ customer }: OrderDraft, { stored }: ValidationContext, report: Report) {
  if (customer.kind === "none") return report("requested_by", "Elige un cliente o crea uno nuevo.");
  if (!customer.name.trim()) report("requested_by", "Escribe el nombre del cliente.");
  else if (/\d/.test(customer.name)) report("requested_by", NAME_HAS_DIGITS);
  if (customer.kind === "existing" && !stored) return;

  const { values, locked } = customerValues(customer.fields, stored);
  if (!usesCompanyDocument(customer, stored)) {
    if (!values.document_type) report("customer.document_type", "Elige el tipo de documento del cliente.");
    if (!values.document_number.trim()) report("customer.document_number", "Escribe el número de documento del cliente.");
  }
  const email = values.email.trim();
  if (email && !locked.has("email") && !z.email().safeParse(email).success) {
    report("customer.email", EMAIL_INVALID_MESSAGE);
  }
}

function checkPlate(line: DraftLine, field: "plate_number" | "plate_to", missing: string, report: Report) {
  const value = line[field].trim();
  const message = value
    ? checksPlateFormat(line.line_type) && validatePlate(value, line.plate_type)
    : takesRangeEnd(line.line_type) && missing;
  if (message) report(lineKey(line.id, field), message);
}

function checkLine(line: DraftLine, report: Report) {
  if (!line.plate_type) report(lineKey(line.id, "plate_type"), "Elige el tipo de placa.");
  if (parseQuantity(line.quantity) === null) {
    report(lineKey(line.id, "quantity"), "Escribe un número entero, desde 0.");
  }
  if (takesPlate(line.line_type)) checkPlate(line, "plate_number", "Escribe la primera placa del rango.", report);
  if (takesRangeEnd(line.line_type)) checkPlate(line, "plate_to", "Escribe la última placa del rango.", report);
  if (requiresCity(line.line_type) && !line.city.trim()) report(lineKey(line.id, "city"), "Elige la ciudad.");
}

// A draft is valid for localStorage while half typed; this schema is the one
// it has to meet to be saved.
function savableDraftSchema(context: ValidationContext) {
  return orderDraftSchema.superRefine((draft, refinement) => {
    const report: Report = (key, message) => refinement.addIssue({ code: "custom", path: [key], message });
    checkHeader(draft, context, report);
    checkCustomer(draft, context, report);
    for (const line of draft.lines) checkLine(line, report);
  });
}

export function validateDraft(draft: OrderDraft, context: ValidationContext): DraftErrors {
  const result = savableDraftSchema(context).safeParse(draft);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
}
