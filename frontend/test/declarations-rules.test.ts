import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { filledCard, filledValues, FORM_OPTIONS } from "@/features/declarations/components/story-fixtures";
import { createDraftStore, parseDraft, readDraft, SAVED_DRAFT_KEY, serializeDraft } from "@/features/declarations/saved-draft";
import {
  type DeclarationFormValues,
  declarationFormSchema,
  emptyFormValues,
  MAX_LENGTHS,
  MESSAGES,
  nextCardIndex,
} from "@/features/declarations/schemas";
import { mapServerErrors } from "@/features/declarations/server-errors";
import { loginRedirectPath } from "@/lib/api/login-redirect";

const schema = declarationFormSchema(FORM_OPTIONS);

function answered(values: DeclarationFormValues = filledValues()): DeclarationFormValues {
  return { ...values, accept_data_policy: true, marketing_consent: "NO" };
}

/** The message of each bad field, by its path. */
function errorsOf(values: DeclarationFormValues): Record<string, string> {
  const result = schema.safeParse(values);
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]));
}

const declarantErrors = (declarant: Partial<DeclarationFormValues["declarant"]>) => {
  const values = answered();
  return errorsOf({ ...values, declarant: { ...values.declarant, ...declarant } });
};
const cardErrors = (card: Parameters<typeof filledCard>[0]) => errorsOf(answered(filledValues([filledCard(card)])));

describe("declaration schema", () => {
  it("accepts a form with its optional fields blank", () => {
    expect(errorsOf(answered())).toEqual({});
  });

  it("asks for every required field, and for none of the optional ones", () => {
    expect(errorsOf(emptyFormValues())).toEqual({
      acting_as: MESSAGES.acting_as,
      "declarant.name": MESSAGES.name,
      "declarant.document_type": MESSAGES.document_type,
      "declarant.document_number": MESSAGES.document_number,
      "declarant.address": MESSAGES.address,
      "declarant.neighborhood": MESSAGES.neighborhood,
      "declarant.municipality": MESSAGES.municipality,
      "declarant.phone": MESSAGES.phone,
      accept_data_policy: MESSAGES.accept_data_policy,
      marketing_consent: MESSAGES.marketing_consent,
      "cards.0.vehicle_type": MESSAGES.vehicle_type,
      "cards.0.plate_number": MESSAGES.plate_number,
      "cards.0.transit_license": MESSAGES.transit_license,
      "cards.0.registered_in": MESSAGES.registered_in,
      "cards.0.reason": MESSAGES.reason,
    });
  });

  it.each(["name", "document_number", "address", "neighborhood"] as const)(
    "counts spaces as blank, and limits the length, in declarant.%s",
    (field) => {
      expect(declarantErrors({ [field]: "   " })).toEqual({ [`declarant.${field}`]: MESSAGES[field] });
      expect(declarantErrors({ [field]: "a".repeat(MAX_LENGTHS[field]) })).toEqual({});
      expect(declarantErrors({ [field]: "a".repeat(MAX_LENGTHS[field] + 1) })).toEqual({
        [`declarant.${field}`]: `Usa máximo ${MAX_LENGTHS[field]} caracteres.`,
      });
    },
  );

  it("takes a listed municipality with or without accents, and no other text", () => {
    expect(declarantErrors({ municipality: "tulua" })).toEqual({});
    expect(declarantErrors({ municipality: "   " })).toEqual({ "declarant.municipality": MESSAGES.municipality });
    expect(declarantErrors({ municipality: "PALMRA" })).toEqual({ "declarant.municipality": MESSAGES.city_unknown });
    expect(cardErrors({ registered_in: "GARANTIA" })).toEqual({ "cards.0.registered_in": MESSAGES.city_unknown });
  });

  it.each(["300 123 4567", "+57 3001234567", "(602) 272 9999", "+1 305 555 0100"])("takes the phone %s", (phone) => {
    expect(declarantErrors({ phone })).toEqual({});
  });

  it.each(["304", "30012345"])("refuses the phone %s", (phone) => {
    expect(declarantErrors({ phone })).toEqual({ "declarant.phone": MESSAGES.phone_format });
  });

  it("limits the optional fields of a card", () => {
    const tooLong = "a".repeat(101);
    expect(Object.keys(cardErrors({ engine_number: tooLong, chassis_number: tooLong, vehicle_brand: tooLong }))).toEqual([
      "cards.0.engine_number",
      "cards.0.chassis_number",
      "cards.0.vehicle_brand",
    ]);
  });

  it("refuses digits in the name and a malformed e-mail", () => {
    expect(declarantErrors({ name: "Ana 2" })).toEqual({ "declarant.name": MESSAGES.name_digits });
    expect(declarantErrors({ email: "ana@" })).toEqual({ "declarant.email": MESSAGES.email });
    expect(declarantErrors({ email: "ana@correo.com" })).toEqual({});
  });

  it("refuses an option the server doesn't offer", () => {
    expect(errorsOf({ ...answered(), acting_as: "GESTOR" })).toEqual({ acting_as: MESSAGES.acting_as });
    expect(cardErrors({ vehicle_type: "ORNAMENTAL", plate_quantity: 1 })).toHaveProperty(["cards.0.vehicle_type"]);
  });

  it.each([
    ["MOTO PARTICULAR", "KWD91", "KWD911"],
    ["MOTO PARTICULAR", "KWD91G", "KW91G"],
    ["CARRO PARTICULAR", "HMF922", "AB12"],
    ["CARRO PÚBLICO", "HMF922", "922HMF"],
    ["MOTO CARRO PARTICULAR", "923NAA", "NAA923"],
    ["MOTO CARRO PÚBLICO", "923NAA", "92NAA"],
    ["REMOLQUE", "R12345", "T12345"],
  ])("checks the plate format of %s", (vehicle_type, valid, invalid) => {
    expect(cardErrors({ vehicle_type, plate_number: valid, plate_quantity: 1 })).toEqual({});
    expect(cardErrors({ vehicle_type, plate_number: invalid, plate_quantity: 1 })).toEqual({
      "cards.0.plate_number": expect.stringMatching(/^Escribe la placa con .+ por ejemplo /),
    });
  });

  it("limits the quantity by type", () => {
    for (const [vehicle_type, max] of Object.entries(FORM_OPTIONS.max_plates_by_type)) {
      const plate_number = { R: "R12345", M: "KWD91G", C: "HMF922" }[vehicle_type[0]] as string;
      const card = { vehicle_type, plate_number: vehicle_type.startsWith("MOTO CARRO") ? "923NAA" : plate_number };
      expect(cardErrors({ ...card, plate_quantity: max })).toEqual({});
      expect(cardErrors({ ...card, plate_quantity: max + 1 })).toHaveProperty(["cards.0.plate_quantity"]);
      expect(cardErrors({ ...card, plate_quantity: 0 })).toHaveProperty(["cards.0.plate_quantity"]);
    }
  });

  it("names the first card on a repeated plate or licence, ignoring case and spaces", () => {
    const cards = [
      filledCard({ transit_license: "ab1" }),
      filledCard({ index: 1, plate_number: "hmf 922", transit_license: "x2" }),
      filledCard({ index: 2, plate_number: "ABC123", transit_license: " AB1 " }),
    ];
    expect(errorsOf(answered(filledValues(cards)))).toEqual({
      "cards.1.plate_number": "Ya está en la tarjeta 1.",
      "cards.2.transit_license": "Ya está en la tarjeta 1.",
    });
  });

  it("numbers a new card after the highest live index", () => {
    expect(nextCardIndex([{ index: 0 }, { index: 4 }])).toBe(5);
    expect(nextCardIndex([{ index: 0 }])).toBe(1);
  });
});

describe("mapServerErrors", () => {
  const place = (key: string, message = "x") => mapServerErrors({ [key]: message }, [0, 2])[0];

  it("finds a card by its index, not its position, and drops the card number", () => {
    expect(place("card_2_plate_number", "Tarjeta 2: Falta la placa.")).toEqual({
      step: "vehicles", field: "cards.1.plate_number", message: "Falta la placa.",
    });
  });

  it("drops the card number under a card's photo, by its index", () => {
    expect(place("card_2_back", "Tarjeta 2: Falta la foto de la tarjeta de propiedad (atrás).")).toEqual({
      step: "photos", field: "card_2_back", message: "Falta la foto de la tarjeta de propiedad (atrás).",
    });
  });

  it.each([
    ["acting_as", "data", "acting_as"],
    ["declarant_phone", "data", "declarant.phone"],
    ["accept_data_policy", "data", "accept_data_policy"],
    ["marketing_consent", "data", "marketing_consent"],
    ["cards", "vehicles", null],
    ["declarant_id_front", "photos", "declarant_id_front"],
    ["card_0_front", "photos", "card_0_front"],
    ["card_2_used_plates", "photos", "card_2_used_plates"],
    ["card_2_plates_lost", "photos", null],
    ["signature", "signature", "signature"],
    ["accept_terms", "signature", "accept_terms"],
  ])("maps %s", (key, step, field) => {
    expect(place(key)).toEqual({ step, field, message: "x" });
  });

  it.each(["card_9_plate_number", "card_1_front", "card_0_unknown", "declarant_unknown", "toString", "other"])(
    "keeps %s as a general message, untouched",
    (key) => {
      expect(place(key, "Tarjeta 9: algo")).toEqual({ step: null, field: null, message: "Tarjeta 9: algo" });
    },
  );
});

describe("saved draft", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  const saved = () => window.localStorage.getItem(SAVED_DRAFT_KEY);
  const draftWith = (change: object) => JSON.stringify({ ...JSON.parse(serializeDraft(filledValues())!), ...change });

  it("brings back what was typed, never the consents", () => {
    const text = serializeDraft(answered())!;
    expect(text).not.toMatch(/accept|marketing|token/);
    expect(parseDraft(text, FORM_OPTIONS)).toEqual(filledValues());
  });

  it.each([
    ["broken JSON", "{not json"],
    ["another version", draftWith({ version: 99 })],
    ["a wrong shape", draftWith({ cards: [{ index: 0 }] })],
    ["no cards", draftWith({ cards: [] })],
    ["repeated indices", draftWith({ cards: [filledCard(), filledCard()] })],
  ])("discards %s", (_label, text) => {
    window.localStorage.setItem(SAVED_DRAFT_KEY, text);
    expect(readDraft(FORM_OPTIONS)).toBeNull();
    expect(saved()).toBeNull();
  });

  it("blanks the options no longer offered, caps the quantity and drops the cards over the limit", () => {
    const text = serializeDraft(
      filledValues([
        filledCard({ vehicle_type: "TRACTOR" }),
        filledCard({ index: 3, vehicle_type: "MOTO PARTICULAR", reason: "OTRO" }),
        filledCard({ index: 4 }),
      ]),
    );
    const draft = parseDraft(text, { ...FORM_OPTIONS, document_types: ["NIT"], max_cards: 2 })!;
    expect(draft.declarant.document_type).toBe("");
    expect(draft.cards).toMatchObject([
      { index: 0, vehicle_type: "", plate_quantity: 2 },
      { index: 3, vehicle_type: "MOTO PARTICULAR", reason: "", plate_quantity: 1 },
    ]);
  });

  it("writes only what changed, and a clear is not undone by a later save of the same form", () => {
    const store = createDraftStore(emptyFormValues());
    store.save(emptyFormValues());
    expect(saved()).toBeNull();
    store.save(filledValues());
    expect(saved()).toContain("Ana María Ruiz");
    store.clear(filledValues());
    store.save(answered());
    expect(saved()).toBeNull();
  });

  it("never throws when storage is blocked", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(readDraft(FORM_OPTIONS)).toBeNull();
    const store = createDraftStore(emptyFormValues());
    expect(() => store.save(filledValues())).not.toThrow();
    expect(() => store.clear(filledValues())).not.toThrow();
  });
});

describe("loginRedirectPath", () => {
  it("keeps an anonymous visitor on the public form, and sends the others to the login", () => {
    expect(loginRedirectPath("/declaracion", "")).toBeNull();
    expect(loginRedirectPath("/declaration", "")).toBeNull();
    expect(loginRedirectPath("/login", "?next=%2F")).toBeNull();
    expect(loginRedirectPath("/declarations", "")).toBe("/login?next=%2Fdeclarations");
    expect(loginRedirectPath("/production", "?order=3")).toBe("/login?next=%2Fproduction%3Forder%3D3");
  });
});
