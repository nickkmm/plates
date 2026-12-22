import { describe, expect, it } from "vitest";
import type { Customer } from "@/features/customers";
import { customerValues, memberName, sameCustomerName } from "@/features/orders/customer-rules";
import { createDraft, createLine, type DraftLine, EMPTY_CUSTOMER_FIELDS, isBlankDraft, type LineType, type OrderDraft } from "@/features/orders/draft-schema";
import { plateToLookUp, repeatedPlates, validatePlate, withLineType, withPlateType } from "@/features/orders/line-rules";
import { toOrderBody } from "@/features/orders/order-body";
import { draftTotals } from "@/features/orders/totals";
import { validateDraft } from "@/features/orders/validate-draft";
import { PLATE_TYPES } from "@/lib/plate-values";

const TODAY = "2026-07-21";
const TARIFFS = new Map([["MOTO PARTICULAR", 35000], ["CARRO PARTICULAR", 60000]]);
const CONTEXT = { today: TODAY, stored: null };
const STORED: Customer = {
  id: 12, name: "MARIA LOPEZ", type: "CLIENTE", document_type: "CÉDULA", document_number: "1020304050",
  document_relation: null, phone: "3001112233", email: "sin-arroba", address: null, neighborhood: null, municipality: null,
  parent: null, members: [], billing: { name: "MARIA LOPEZ", document_type: "CÉDULA", document_number: "1020304050" },
};
const COMPANY = { id: 30, name: "FLOTA ANDINA SAS", has_document: true };

const line = (changes: Partial<DraftLine> = {}): DraftLine => ({ ...createLine(1), ...changes });

/** A draft that can be saved, with these lines. */
function draft(lines: DraftLine[] = [line()], changes: Partial<OrderDraft> = {}): OrderDraft {
  const blank = createDraft();
  return {
    ...blank,
    header: { ...blank.header, order_number: "598", payment_method: "EFECTIVO" },
    customer: {
      kind: "new", name: "LUIS PEREZ", parent: null,
      fields: { ...EMPTY_CUSTOMER_FIELDS, document_type: "CÉDULA", document_number: "94500111" },
    },
    lines,
    ...changes,
  };
}

describe("draft totals", () => {
  it("leaves voided orders and annulled plates out of the total, not of the count", () => {
    const lines = [line(), line({ line_type: "anulada_orden" }), line({ line_type: "placa_anulada", quantity: "2" })];
    expect(draftTotals(lines, TARIFFS)).toEqual({ plateCount: 4, total: 35000, unpricedLines: 0 });
  });

  it("counts a blank price as the tariff, and says which lines have none", () => {
    const cleared = line({ price_edited: true, unit_price: null, quantity: "3" });
    const noTariff = line({ plate_type: "ORNAMENTAL" });
    expect(draftTotals([cleared, noTariff], TARIFFS)).toEqual({ plateCount: 4, total: 105000, unpricedLines: 1 });
  });

  it("uses a typed price, also 0, and charges nothing for quantity 0", () => {
    const lines = [line({ price_edited: true, unit_price: 1000 }), line({ price_edited: true, unit_price: 0 }), line({ quantity: "0" })];
    expect(draftTotals(lines, TARIFFS)).toEqual({ plateCount: 2, total: 1000, unpricedLines: 0 });
  });
});

describe("line types", () => {
  it.each<[LineType, string[], string, string]>([
    ["placa", ["city"], "KWD91G", ""],
    ["rango", ["city"], "KWD91G", "KWD95G"],
    ["reposicion", ["city"], "", ""],
    ["anulada_orden", [], "", ""],
    ["placa_anulada", ["city"], "KWD91G", ""],
    ["muestra", ["city"], "KWD91G", ""],
  ])("%s keeps and requires its own fields", (type, missing, plate, plateTo) => {
    const changed = withLineType(line({ line_type: "rango", plate_number: "KWD91G", plate_to: "KWD95G" }), type);
    expect([changed.plate_number, changed.plate_to]).toEqual([plate, plateTo]);

    const errors = validateDraft(draft([{ ...changed, plate_type: "CARRO PARTICULAR", plate_number: "", plate_to: "", city: "" }]), CONTEXT);
    const ends = type === "rango" ? ["lines.1.plate_number", "lines.1.plate_to"] : [];
    expect(Object.keys(errors)).toEqual([...ends, ...missing.map((field) => `lines.1.${field}`)]);
  });

  it("takes any text for a sample and the type's format for the rest", () => {
    const text = { plate_number: "CUALQUIER COSA" };
    expect(validateDraft(draft([line({ ...text, line_type: "muestra" })]), CONTEXT)).toEqual({});
    expect(validateDraft(draft([line(text)]), CONTEXT)["lines.1.plate_number"]).toBe(
      "La placa 'CUALQUIER COSA' no tiene el formato de MOTO PARTICULAR: 3 letras y 2 números, con o sin 1 letra al final (ej. KWD91G o KWD91).",
    );
  });

  it("starts as a MOTO PARTICULAR from COLOMBIA, and needs a whole quantity from 0", () => {
    expect(createLine(1)).toMatchObject({ line_type: "placa", plate_type: "MOTO PARTICULAR", quantity: "1", city: "COLOMBIA" });
    const messages = ["0", "", "-1", "1.5"].map((quantity) => validateDraft(draft([line({ quantity })]), CONTEXT)["lines.1.quantity"]);
    expect(messages).toEqual([undefined, ...Array(3).fill("Escribe un número entero, desde 0.")]);
  });
});

describe("plate formats", () => {
  it.each([
    ["MOTO PARTICULAR", ["KWD91G", "KWD91"], "HMF922"],
    ["CARRO PARTICULAR", ["HMF922"], "KWD91G"],
    ["MOTO CARRO PARTICULAR", ["923NAA"], "HMF922"],
    ["MOTO CARRO PÚBLICO", ["923NAA"], "HMF922"],
    ["CARRO PÚBLICO", ["HMF922"], "923NAA"],
    ["REMOLQUE", ["R12345", "S12345"], "T12345"],
    ["ORNAMENTAL", ["HMF922"], "HM9222"],
  ] as const)("%s", (type, valid, invalid) => {
    for (const plate of valid) expect(validatePlate(plate, type)).toBeNull();
    expect(validatePlate(invalid, type)).toContain(`no tiene el formato de ${type}`);
  });

  it("covers the seven types", () => {
    expect(PLATE_TYPES).toHaveLength(7);
  });
});

describe("changing the plate type", () => {
  it("removes a suggested COLOMBIA for a car, keeps a typed city, and suggests it again", () => {
    const car = withPlateType(line(), "CARRO PARTICULAR", true);
    expect(car.city).toBe("");
    expect(withPlateType(line({ city: "COLOMBIA", city_suggested: false }), "CARRO PÚBLICO", true).city).toBe("COLOMBIA");
    expect(withPlateType(car, "REMOLQUE", true).city).toBe("COLOMBIA");
    expect(withPlateType({ ...car, city: "CALI" }, "REMOLQUE", true).city).toBe("CALI");
  });

  it("replaces a typed price with the type's tariff only when there is one", () => {
    const typed = line({ unit_price: 1000, price_edited: true });
    expect(withPlateType(typed, "CARRO PARTICULAR", true).price_edited).toBe(false);
    expect(withPlateType(typed, "ORNAMENTAL", false)).toMatchObject({ unit_price: 1000, price_edited: true });
  });
});

describe("plates to look up", () => {
  it("skips lines without a plate, markers and half-typed numbers", () => {
    expect(plateToLookUp(line({ plate_number: "KWD91G" }))).toBe("KWD91G");
    expect(plateToLookUp(line({ plate_number: "KWD9" }))).toBeNull();
    expect(plateToLookUp(line({ line_type: "anulada_orden", plate_number: "KWD91G" }))).toBeNull();
    for (const plate of ["muestra", "INGSE", "KWP", "S/N"]) {
      expect(plateToLookUp(line({ line_type: "muestra", plate_number: plate }))).toBeNull();
    }
  });

  it("finds the plates typed twice", () => {
    const lines = ["KWD91G", "KWD92G", "KWD91G"].map((plate_number, id) => line({ id, plate_number }));
    expect([...repeatedPlates(lines)]).toEqual(["KWD91G"]);
  });
});

describe("customer fields", () => {
  const ALL = {
    type: "", document_type: "NIT", document_number: "9", document_relation: "DUEÑO", phone: "3", email: "a@b.co",
    address: "CALLE 1", neighborhood: "CENTRO", municipality: "CALI",
  } as const;

  it.each([
    ["CLIENTE", { document_relation: "DUEÑO", address: "CALLE 1", neighborhood: "CENTRO", municipality: "CALI" }],
    ["GESTOR", { document_relation: "", address: "CALLE 1", neighborhood: "CENTRO", municipality: "CALI" }],
    ["EMPRESA", { document_relation: "", address: "", neighborhood: "", municipality: "" }],
    ["TRÁNSITO", { document_relation: "", address: "", neighborhood: "", municipality: "" }],
  ] as const)("%s has its own", (type, expected) => {
    expect(customerValues({ ...ALL, type }, null).values).toMatchObject({ ...expected, phone: "3" });
  });

  it("locks what is stored, lets the gaps be filled and sends both", () => {
    const fields = { ...EMPTY_CUSTOMER_FIELDS, phone: "999", municipality: "CALI" };
    const { values, locked } = customerValues(fields, STORED);
    expect([...locked]).toEqual(["type", "document_type", "document_number", "phone", "email"]);
    expect(values).toMatchObject({ phone: "3001112233", municipality: "CALI" });

    const existing = draft([line()], { customer: { kind: "existing", id: 12, name: "MARIA LOPEZ", fields } });
    // A stored email that isn't valid can't be corrected here, so it doesn't block the save.
    expect(validateDraft(existing, { today: TODAY, stored: STORED })).toEqual({});
    expect(toOrderBody(existing, { today: TODAY, stored: STORED, tariffs: TARIFFS })).toMatchObject({
      requested_by: "MARIA LOPEZ",
      customer: { type: "CLIENTE", document_number: "1020304050", phone: "3001112233", municipality: "CALI", address: null },
    });
  });

  it("asks for no document when the company has one", () => {
    const customer = { kind: "new" as const, name: "FLOTA ANDINA LUIS", parent: COMPANY, fields: EMPTY_CUSTOMER_FIELDS };
    const member = draft([line()], { customer });
    expect(validateDraft(member, CONTEXT)).toEqual({});
    expect(toOrderBody(member, { ...CONTEXT, tariffs: TARIFFS }).customer).toMatchObject({ parent_customer_id: 30, document_number: null });
    const withoutDocument = draft([line()], { customer: { ...customer, parent: { ...COMPANY, has_document: false } } });
    expect(Object.keys(validateDraft(withoutDocument, CONTEXT))).toEqual(["customer.document_type", "customer.document_number"]);
  });

  it("asks a stored member for no document either", () => {
    const stored: Customer = {
      ...STORED, email: null, document_type: null, document_number: null, parent: { id: 30, name: COMPANY.name },
      billing: { name: COMPANY.name, document_type: "NIT", document_number: "900123456" },
    };
    const existing = draft([line()], { customer: { kind: "existing", id: 12, name: "MARIA LOPEZ", fields: EMPTY_CUSTOMER_FIELDS } });
    expect(validateDraft(existing, { today: TODAY, stored })).toEqual({});
    expect(toOrderBody(existing, { today: TODAY, stored, tariffs: TARIFFS }).customer.parent_customer_id).toBeNull();
  });

  it.each([
    ["ANA", "FLOTA ANDINA SAS", "FLOTA ANDINA ANA"],
    ["Ana Flota Andina", "FLOTA ANDINA S.A.S.", "FLOTA ANDINA ANA"],
    ["FLOTA ANDINA ANA", "FLOTA ANDINA LTDA", "FLOTA ANDINA ANA"],
    ["HÉCTOR", "FLOTA", "FLOTA HÉCTOR"],
  ])("puts %s of %s as %s", (name, company, expected) => {
    expect(memberName(name, company)).toBe(expected);
  });

  it("requires a name without digits, the document and a valid email", () => {
    const bad = draft([line()], { customer: { kind: "new", name: "KWD91G", parent: null, fields: { ...EMPTY_CUSTOMER_FIELDS, email: "ana" } } });
    expect(Object.keys(validateDraft(bad, CONTEXT))).toEqual([
      "requested_by", "customer.document_type", "customer.document_number", "customer.email",
    ]);
  });

  it("compares names without case, accents or extra spaces", () => {
    expect(sameCustomerName(" María  López", "MARIA LOPEZ")).toBe(true);
    expect(sameCustomerName("MARIA LOPEZ", "MARIO LOPEZ")).toBe(false);
  });
});

describe("the order's header", () => {
  it("is dated today until someone picks a date, and never in the future", () => {
    const { header } = draft();
    expect(toOrderBody(draft(), { ...CONTEXT, tariffs: TARIFFS }).order_date).toBe(TODAY);
    const dated = (order_date: string) => validateDraft(draft([line()], { header: { ...header, order_date } }), CONTEXT).order_date;
    expect(dated("2026-07-22")).toBe("La fecha 22/07/2026 es futura. Corrige la fecha.");
    expect(dated("")).toBe("Elige la fecha del pedido.");
    expect(dated("2026-07-20")).toBeUndefined();
  });

  it("is required: number, payment method and customer", () => {
    expect(Object.keys(validateDraft(createDraft(), CONTEXT))).toEqual(["order_number", "payment_method", "requested_by"]);
  });
});

describe("the request body", () => {
  it("sends blanks as null, the shown price and only what was confirmed", () => {
    const lines = [
      line({ plate_number: "KWD91G" }),
      line({ id: 2, price_edited: true, unit_price: 0 }),
      line({ id: 3, line_type: "rango", plate_number: "KWD91G", plate_to: "KWD95G", quantity: "5", plate_type: "ORNAMENTAL" }),
    ];
    const body = toOrderBody(draft(lines), { ...CONTEXT, tariffs: TARIFFS }, { confirm_duplicate: true });
    expect(body).toMatchObject({
      receipt_type: null, notes: null, declaration_id: null,
      confirm_duplicate: true, confirm_order_duplicate: false, replace: false,
    });
    expect(body.lines.map((sent) => [sent.plate_number, sent.plate_to, sent.quantity, sent.unit_price])).toEqual([
      ["KWD91G", null, 1, 35000],
      [null, null, 1, 0],
      ["KWD91G", "KWD95G", 5, null],
    ]);
  });
});

it("a draft is blank until something changes", () => {
  expect(isBlankDraft(createDraft())).toBe(true);
  expect(isBlankDraft({ ...createDraft(), lines: [createLine(7)] })).toBe(true);
  expect(isBlankDraft({ ...createDraft(), lines: [createLine(1), createLine(2)] })).toBe(false);
});
