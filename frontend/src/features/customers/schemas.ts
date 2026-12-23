import { z } from "zod";
import { BAD_USERNAME_MESSAGE, PASSWORD_MIN_LENGTH, SHORT_PASSWORD_MESSAGE, USERNAME_PATTERN } from "@/features/users";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type Customer = components["schemas"]["CustomerOut"];
export type CustomerSummary = components["schemas"]["CustomerSummary"];
export type CustomerRef = components["schemas"]["CustomerRefOut"];
export type CustomerUpdate = components["schemas"]["CustomerUpdate"];
/** A PATCH body: the generated type lists every key, but an omitted key keeps its value. */
export type CustomerChanges = Partial<CustomerUpdate>;
export type OwnershipCard = components["schemas"]["OwnershipCardOut"];
export type PortalUser = components["schemas"]["PortalUserOut"];
export type PortalUserCreate = components["schemas"]["PortalUserCreate"];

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
  parent_customer_id: z.string(),
});

export type CustomerFormInput = z.input<typeof customerFormSchema>;
export type CustomerFormValues = z.output<typeof customerFormSchema>;
export type CustomerField = keyof CustomerFormValues;

export const CUSTOMER_FIELDS = Object.keys(customerFormSchema.shape) as CustomerField[];

/** The form's values for a stored customer: a null column is an empty field. */
export function toFormValues(customer: Customer): CustomerFormInput {
  const stored = { ...customer, parent_customer_id: customer.parent && String(customer.parent.id) };
  return Object.fromEntries(CUSTOMER_FIELDS.map((field) => [field, stored[field] ?? ""])) as CustomerFormInput;
}

function apiValue(field: CustomerField, value: string): string | number | null {
  if (value === "") return null;
  return field === "parent_customer_id" ? Number(value) : value;
}

/** The PATCH body: only the fields the user changed, a blank one as null. */
export function changedFields(
  values: CustomerFormValues,
  dirty: Partial<Record<CustomerField, boolean | undefined>>,
): CustomerChanges {
  return Object.fromEntries(
    CUSTOMER_FIELDS.filter((field) => dirty[field]).map((field) => [field, apiValue(field, values[field])]),
  );
}

/** True when a customer has none of the data the list shows ("Sin datos"). */
export function lacksData(customer: CustomerSummary): boolean {
  return customer.parent === null && [
    customer.type,
    customer.document_type,
    customer.document_number,
    customer.phone,
    customer.email,
    customer.municipality,
  ].every((value) => !value);
}

export const CUSTOMER_SEARCH_FAILED = "No pudimos buscar clientes. Revisa tu conexión e inténtalo de nuevo.";

export function parentOptions(customers: readonly CustomerSummary[], customerId?: number): CustomerSummary[] {
  const parents = customers.filter(({ id, parent }) => parent === null && id !== customerId);
  const isCompany = ({ type }: CustomerSummary) => type === "EMPRESA";
  return [...parents.filter(isCompany), ...parents.filter((customer) => !isCompany(customer))];
}

export function parentHint({ name, parent, members, billing }: Customer): string {
  if (members.length > 0) return "Ya tiene personas o sedes a su nombre, así que no puede pertenecer a otra empresa.";
  if (!parent) return "La empresa a la que pertenece esta persona o sede.";
  return billing.name === name ? "Se factura con su propio documento." : `Se factura con los datos de ${billing.name}.`;
}

export type CustomerFilters = { q: string; type: string };

// PORTAL_TYPES, MSG_PORTAL_TYPE, MSG_PORTAL_DOCUMENT and portal_ineligibility
// of app/customers/service.py: who may get portal users. The API checks it
// again on create (409 customer_not_eligible).
export const PORTAL_TYPES = ["GESTOR", "EMPRESA", "TRÁNSITO"] as const;
export const PORTAL_TYPE_MESSAGE =
  "Solo los clientes de tipo GESTOR, EMPRESA o TRÁNSITO pueden tener acceso al portal. Cambia el tipo del cliente si corresponde.";
export const PORTAL_DOCUMENT_MESSAGE =
  "Este cliente necesita tipo y número de documento antes de tener acceso al portal.";

/** Why a customer can't get portal users, and the form field that fixes it. */
export type PortalIneligibility = { field: "type" | "document_type"; message: string };

/** Null when the stored customer may get portal users, else the reason, the type first. */
export function portalIneligibility(
  customer: Pick<Customer, "type" | "document_type" | "document_number">,
): PortalIneligibility | null {
  if (!(PORTAL_TYPES as readonly (string | null)[]).includes(customer.type)) {
    return { field: "type", message: PORTAL_TYPE_MESSAGE };
  }
  if (!customer.document_type || !customer.document_number) {
    return { field: "document_type", message: PORTAL_DOCUMENT_MESSAGE };
  }
  return null;
}

// The users screen's rules (app/auth/service.py): the same username pattern
// and password length.
export const portalUserSchema = z.object({
  username: z.string().trim().regex(USERNAME_PATTERN, BAD_USERNAME_MESSAGE),
  temporary_password: z.string().min(PASSWORD_MIN_LENGTH, SHORT_PASSWORD_MESSAGE),
});

export type PortalUserFormValues = z.output<typeof portalUserSchema>;
export type PortalUserField = keyof PortalUserFormValues;

export const EMPTY_PORTAL_USER: PortalUserFormValues = { username: "", temporary_password: "" };

const PORTAL_USER_FIELDS: readonly string[] = ["username", "temporary_password"];

/**
 * Where an error of POST /api/customers/{id}/users shows: each 400
 * invalid_fields message under its field, 409 username_exists under Usuario,
 * anything else (409 customer_not_eligible included) as one banner.
 */
export function placePortalUserError(error: ApiError): {
  fields: Partial<Record<PortalUserField, string>>;
  banner: string | null;
} {
  if (error.code === "invalid_fields" && error.fields) {
    const entries = Object.entries(error.fields);
    if (entries.length > 0 && entries.every(([field]) => PORTAL_USER_FIELDS.includes(field))) {
      return { fields: Object.fromEntries(entries), banner: null };
    }
  }
  if (error.status === 409 && error.code === "username_exists") return { fields: { username: error.message }, banner: null };
  return { fields: {}, banner: error.message };
}

/** "1 usuario", "3 usuarios". */
export function portalUserCount(count: number): string {
  return `${count} ${count === 1 ? "usuario" : "usuarios"}`;
}
