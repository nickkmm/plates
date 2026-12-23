import { describe, expect, it } from "vitest";
import { CUSTOMER_TYPES, DOCUMENT_RELATIONS, DOCUMENT_TYPES, changedFields, customerFormSchema } from "@/features/customers";

const VALID = {
  name: "PTO.V",
  type: "",
  document_type: "",
  document_number: "",
  document_relation: "",
  phone: "",
  email: "",
  address: "",
  neighborhood: "",
  municipality: "",
  parent_customer_id: "",
};

function messages(values: Record<string, string>) {
  const result = customerFormSchema.safeParse({ ...VALID, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe("customer form schema", () => {
  it("has the vocabularies of app/shared/normalize.py", () => {
    expect(CUSTOMER_TYPES).toEqual(["TRÁNSITO", "EMPRESA", "GESTOR", "CLIENTE"]);
    expect(DOCUMENT_TYPES).toEqual(["NIT", "CÉDULA", "CÉDULA DE EXTRANJERÍA", "OTROS"]);
    expect(DOCUMENT_RELATIONS).toEqual(["DUEÑO", "POSEEDOR", "OTROS"]);
  });

  it("accepts a name alone and trims every field", () => {
    expect(customerFormSchema.parse({ ...VALID, name: "  PTO.V ", phone: " 300 " })).toMatchObject({
      name: "PTO.V",
      phone: "300",
    });
  });

  it("requires the name with the API's message", () => {
    expect(messages({ name: "   " })).toEqual({ name: "El nombre no puede quedar vacío." });
  });

  it("limits the vocabularies to their lists", () => {
    expect(messages({ type: "CLIENTE", document_type: "NIT", document_relation: "DUEÑO" })).toEqual({});
    expect(Object.keys(messages({ type: "XYZ", document_type: "PASAPORTE", document_relation: "X" }))).toEqual([
      "type",
      "document_type",
      "document_relation",
    ]);
  });

  it("checks a non-empty email", () => {
    expect(messages({ email: "ana@empresa.com" })).toEqual({});
    expect(messages({ email: "ana" })).toEqual({ email: "Escribe un correo válido, como nombre@empresa.com." });
  });

  it("builds a PATCH body from the changed fields only, a blank one as null", () => {
    const values = customerFormSchema.parse({ ...VALID, phone: "3001234567" });
    expect(changedFields(values, { phone: true, email: true, name: false })).toEqual({ phone: "3001234567", email: null });
  });

  it("sends the company as its id, or null to leave it", () => {
    const values = customerFormSchema.parse({ ...VALID, parent_customer_id: "30" });
    expect(changedFields(values, { parent_customer_id: true })).toEqual({ parent_customer_id: 30 });
    expect(changedFields({ ...values, parent_customer_id: "" }, { parent_customer_id: true })).toEqual({ parent_customer_id: null });
  });
});
