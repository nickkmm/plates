import { allowsAddress, allowsDocumentRelation, type Customer } from "@/features/customers";
import { CUSTOMER_FIELDS, type CustomerField, type CustomerFields } from "@/features/orders/draft-schema";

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

/** Case, accents and extra spaces don't make another customer. */
export function sameCustomerName(one: string, other: string): boolean {
  const fold = (name: string) =>
    name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/\s+/g, " ").trim();
  return fold(one) === fold(other);
}
