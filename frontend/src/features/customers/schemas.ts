import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type Customer = components["schemas"]["CustomerOut"];
export type CustomerSummary = components["schemas"]["CustomerSummary"];
export type CustomerUpdate = components["schemas"]["CustomerUpdate"];
/** A PATCH body: the generated type lists every key, but an omitted key keeps its value. */
export type CustomerChanges = Partial<CustomerUpdate>;
export type OwnershipCard = components["schemas"]["OwnershipCardOut"];

// The closed vocabularies, equal to app/shared/normalize.py. They are stored
// and shown in capitals, as staff write them.
export const CUSTOMER_TYPES = ["TRÁNSITO", "EMPRESA", "GESTOR", "CLIENTE"] as const;
export const DOCUMENT_TYPES = ["NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS"] as const;
export const DOCUMENT_RELATIONS = ["DUEÑO", "POSEEDOR", "OTROS"] as const;

// app/customers/service.py, MSG_NAME_REQUIRED.
export const NAME_REQUIRED_MESSAGE = "El nombre no puede quedar vacío.";
export const EMAIL_INVALID_MESSAGE = "Escribe un correo válido, como nombre@empresa.com.";

// apply_type_rules in app/customers/service.py: Propietario/Poseedor only for
// CLIENTE; Dirección, Barrio and Municipio only for GESTOR and CLIENTE.
export function allowsDocumentRelation(type: string): boolean {
  return type === "CLIENTE";
}

export function allowsAddress(type: string): boolean {
  return type === "GESTOR" || type === "CLIENTE";
}

export const ADDRESS_FIELDS = ["address", "neighborhood", "municipality"] as const;

// An empty select is "", never null, so every field is a string.
function vocabulary(values: readonly [string, ...string[]], message: string) {
  return z.union([z.literal(""), z.enum(values, { error: message })], { error: message });
}

export const customerFormSchema = z.object({
  name: z.string().trim().min(1, NAME_REQUIRED_MESSAGE),
  type: vocabulary(CUSTOMER_TYPES, "Elige un tipo de cliente de la lista."),
  document_type: vocabulary(DOCUMENT_TYPES, "Elige un tipo de documento de la lista."),
  document_number: z.string().trim(),
  document_relation: vocabulary(DOCUMENT_RELATIONS, "Elige Propietario/Poseedor de la lista."),
  phone: z.string().trim(),
  email: z
    .string()
    .trim()
    .refine((value) => value === "" || z.email().safeParse(value).success, EMAIL_INVALID_MESSAGE),
  address: z.string().trim(),
  neighborhood: z.string().trim(),
  municipality: z.string().trim(),
});

export type CustomerFormInput = z.input<typeof customerFormSchema>;
export type CustomerFormValues = z.output<typeof customerFormSchema>;
export type CustomerField = keyof CustomerFormValues;

export const CUSTOMER_FIELDS = Object.keys(customerFormSchema.shape) as CustomerField[];

/** The form's values for a stored customer: a null column is an empty field. */
export function toFormValues(customer: Customer): CustomerFormInput {
  return Object.fromEntries(CUSTOMER_FIELDS.map((field) => [field, customer[field] ?? ""])) as CustomerFormInput;
}

/** The PATCH body: only the fields the user changed, a blank one as null. */
export function changedFields(
  values: CustomerFormValues,
  dirty: Partial<Record<CustomerField, boolean | undefined>>,
): CustomerChanges {
  return Object.fromEntries(
    CUSTOMER_FIELDS.filter((field) => dirty[field]).map((field) => [field, values[field] === "" ? null : values[field]]),
  );
}

/** True when a customer has none of the data the list shows ("Sin datos"). */
export function lacksData(customer: CustomerSummary): boolean {
  return [customer.type, customer.document_number, customer.phone, customer.email, customer.municipality].every(
    (value) => !value,
  );
}

/** "NIT 900123456", or the number alone without a type. */
export function formatDocument(customer: Pick<CustomerSummary, "document_type" | "document_number">): string {
  if (!customer.document_number) return "";
  return customer.document_type ? `${customer.document_type} ${customer.document_number}` : customer.document_number;
}

export type CustomerFilters = { q: string; type: string };
