import { allowsAddress, allowsDocumentRelation, type Customer } from "@/features/customers";
import { CUSTOMER_FIELDS, type CustomerField, type CustomerFields, type DraftCustomer } from "@/features/orders/draft-schema";

/** Whether a customer type has the field (apply_type_rules in app/customers/service.py). */
export function fieldApplies(field: CustomerField, type: string): boolean {
  if (field === "document_relation") return allowsDocumentRelation(type);
  if (field === "address" || field === "neighborhood" || field === "municipality") return allowsAddress(type);
  return true;
}

/** The typed fields without the ones their type excludes. */
export function applyTypeRules(fields: CustomerFields): CustomerFields {
  return Object.fromEntries(
    CUSTOMER_FIELDS.map((field) => [field, fieldApplies(field, fields.type) ? fields[field] : ""]),
  ) as CustomerFields;
}

export type CustomerValues = {
  /** What the block shows and the save sends. */
  values: Record<CustomerField, string>;
  /** Stored values: an order never overwrites them, so they can't be edited here. */
  locked: ReadonlySet<CustomerField>;
};

/** The stored customer completed with what was typed; a stored value always wins. */
export function customerValues(fields: CustomerFields, stored: Customer | null): CustomerValues {
  const type = stored?.type || fields.type;
  const locked = new Set(CUSTOMER_FIELDS.filter((field) => fieldApplies(field, type) && stored?.[field]));
  const values = Object.fromEntries(
    CUSTOMER_FIELDS.map((field) => [
      field,
      fieldApplies(field, type) ? (locked.has(field) ? stored?.[field] : fields[field]) : "",
    ]),
  ) as Record<CustomerField, string>;
  return { values, locked };
}

export function usesCompanyDocument(customer: DraftCustomer, stored: Customer | null): boolean {
  const hasCompanyDocument = stored
    ? stored.parent !== null && Boolean(stored.billing.document_number)
    : customer.kind === "new" && customer.parent?.has_document === true;
  return hasCompanyDocument && !customerValues(customer.fields, stored).values.document_number.trim();
}

function foldName(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/\s+/g, " ").trim();
}

/** Case, accents and extra spaces don't make another customer. */
export function sameCustomerName(one: string, other: string): boolean {
  return foldName(one) === foldName(other);
}

const LEGAL_SUFFIX = /[\s,]+(S\.?\s?A\.?\s?S|S\.?\s?A|LTDA|E\.?\s?U|S\.?\s?C\.?\s?A|S\.?\s?EN\s?C)\.?$/i;

export function memberName(name: string, companyName: string): string {
  const prefix = companyName.trim().replace(LEGAL_SUFFIX, "").toUpperCase().split(/\s+/);
  const words = name.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const start = words.findIndex((_, index) => prefix.every((word, offset) => foldName(words[index + offset] ?? "") === foldName(word)));
  const own = start === -1 ? words : [...words.slice(0, start), ...words.slice(start + prefix.length)];
  return [...prefix, ...own].join(" ");
}
