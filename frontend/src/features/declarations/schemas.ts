import { z } from "zod";
import type { components } from "@/lib/api/schema";
import { normalizePlate } from "@/lib/format";

export type DeclarationFormOptions = components["schemas"]["DeclarationFormOut"];

/** What the rules need of the options of GET /api/public/declaration-form. */
export type DeclarationRules = Pick<
  DeclarationFormOptions,
  "document_types" | "reasons" | "vehicle_types" | "max_plates_by_type" | "max_cards" | "marketing"
>;

// The public form is only for people who declare for themselves: the server
// refuses a GESTOR (app/declarations/submission.py).
export const ACTING_AS_CHOICES = [
  { value: "PROPIETARIO", label: "Propietario (tarjeta de propiedad)" },
  { value: "POSEEDOR", label: "Poseedor" },
] as const;

export const LOSS_REASON = "PÉRDIDA";

const REASON_LABELS: Readonly<Record<string, string>> = {
  DETERIORO: "Deterioro de las placas",
  [LOSS_REASON]: "Pérdida o hurto de las placas",
};

export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason;
}

// The maxlength of each field in today's form (declaration.html).
export const MAX_LENGTHS = {
  name: 200,
  document_number: 30,
  address: 200,
  neighborhood: 100,
  municipality: 100,
  phone: 30,
  email: 200,
  plate_number: 10,
  transit_license: 40,
  engine_number: 40,
  chassis_number: 40,
  registered_in: 100,
  vehicle_brand: 100,
} as const;

export const MESSAGES = {
  acting_as: "Elige si eres propietario o poseedor.",
  name: "Escribe tu nombre completo.",
  name_digits: "Escribe tu nombre sin números.",
  document_type: "Elige el tipo de documento.",
  document_number: "Escribe tu número de documento.",
  address: "Escribe tu dirección de domicilio.",
  neighborhood: "Escribe tu barrio.",
  municipality: "Escribe tu municipio.",
  phone: "Escribe tu teléfono.",
  email: "Escribe un correo como nombre@correo.com.",
  accept_data_policy: "Autoriza el tratamiento de tus datos para continuar.",
  marketing_consent: "Elige SÍ o NO.",
  vehicle_type: "Elige el tipo de vehículo.",
  plate_number: "Escribe la placa.",
  transit_license: "Escribe el número de la licencia de tránsito.",
  registered_in: "Escribe dónde está matriculado el vehículo.",
  reason: "Elige el motivo de la solicitud.",
  no_cards: "Agrega al menos una tarjeta de propiedad.",
} as const;

export function tooLongMessage(max: number): string {
  return `Usa máximo ${max} caracteres.`;
}

export function tooManyCardsMessage(max: number): string {
  return `Puedes declarar hasta ${max} ${max === 1 ? "tarjeta" : "tarjetas"} de propiedad.`;
}

export function quantityMessage(max: number): string {
  return max === 1 ? "Este tipo de vehículo lleva 1 placa." : `Elige entre 1 y ${max} placas.`;
}

/** `number` is the position, from 1, of the card that already has the value. */
export function repeatedMessage(number: number): string {
  return `Ya está en la tarjeta ${number}.`;
}

const CAR = { pattern: /^[A-Z]{3}\d{3}$/, description: "3 letras y 3 números, por ejemplo HMF922" };
const MOTO_CARRO = { pattern: /^\d{3}[A-Z]{3}$/, description: "3 números y 3 letras, por ejemplo 923NAA" };

// PLATE_PATTERNS and _PLATE_DESC in app/shared/normalize.py.
const PLATE_FORMATS: Readonly<Record<string, { pattern: RegExp; description: string }>> = {
  "MOTO PARTICULAR": {
    pattern: /^[A-Z]{3}\d{2}[A-Z]?$/,
    description: "3 letras y 2 números, con o sin 1 letra al final, por ejemplo KWD91G o KWD91",
  },
  "CARRO PARTICULAR": CAR,
  "CARRO PÚBLICO": CAR,
  "MOTO CARRO PARTICULAR": MOTO_CARRO,
  "MOTO CARRO PÚBLICO": MOTO_CARRO,
  REMOLQUE: { pattern: /^[RS]\d{5}$/, description: "R o S y 5 números, por ejemplo R12345" },
};

/** The format error of a typed plate, or null: nothing to check before a type is chosen. */
export function plateFormatError(plate: string, vehicleType: string): string | null {
  const format = PLATE_FORMATS[vehicleType];
  if (!format || format.pattern.test(normalizePlate(plate))) return null;
  return `Escribe la placa con ${format.description}.`;
}

/** Most plates a card can ask for: 2 while no type is chosen, as today's form. */
export function maxPlatesFor(rules: Pick<DeclarationRules, "max_plates_by_type">, vehicleType: string): number {
  return vehicleType ? (rules.max_plates_by_type[vehicleType] ?? 1) : 2;
}

/** A car starts with its two plates; every other vehicle with one. */
export function defaultQuantityFor(rules: Pick<DeclarationRules, "max_plates_by_type">, vehicleType: string): number {
  return vehicleType && maxPlatesFor(rules, vehicleType) === 2 ? 2 : 1;
}

type TextRule = { max: number; required?: string; check?: (text: string) => string | null };

// Whitespace only counts as blank, as on the server, which strips every field.
function textField({ max, required, check }: TextRule) {
  return z.string().superRefine((value, context) => {
    const text = value.trim();
    let message: string | null = null;
    if (text === "") message = required ?? null;
    else if (text.length > max) message = tooLongMessage(max);
    else message = check?.(text) ?? null;
    if (message) context.addIssue({ code: "custom", message });
  });
}

function choice(options: readonly string[], message: string) {
  return z.string().refine((value) => options.includes(value), message);
}

const declarantSchema = (rules: DeclarationRules) =>
  z.object({
    name: textField({
      max: MAX_LENGTHS.name,
      required: MESSAGES.name,
      check: (text) => (/\p{Nd}/u.test(text) ? MESSAGES.name_digits : null),
    }),
    document_type: choice(rules.document_types, MESSAGES.document_type),
    document_number: textField({ max: MAX_LENGTHS.document_number, required: MESSAGES.document_number }),
    address: textField({ max: MAX_LENGTHS.address, required: MESSAGES.address }),
    neighborhood: textField({ max: MAX_LENGTHS.neighborhood, required: MESSAGES.neighborhood }),
    municipality: textField({ max: MAX_LENGTHS.municipality, required: MESSAGES.municipality }),
    phone: textField({ max: MAX_LENGTHS.phone, required: MESSAGES.phone }),
    // The browser's own type="email" rule, which today's form relies on.
    email: textField({
      max: MAX_LENGTHS.email,
      check: (text) => (z.regexes.html5Email.test(text) ? null : MESSAGES.email),
    }),
  });

const cardSchema = (rules: DeclarationRules) =>
  z
    .object({
      /** The <i> of card_<i>_*: stable while the card lives, so possibly sparse. */
      index: z.number(),
      vehicle_type: choice(rules.vehicle_types, MESSAGES.vehicle_type),
      plate_number: textField({ max: MAX_LENGTHS.plate_number, required: MESSAGES.plate_number }),
      transit_license: textField({ max: MAX_LENGTHS.transit_license, required: MESSAGES.transit_license }),
      engine_number: textField({ max: MAX_LENGTHS.engine_number }),
      chassis_number: textField({ max: MAX_LENGTHS.chassis_number }),
      registered_in: textField({ max: MAX_LENGTHS.registered_in, required: MESSAGES.registered_in }),
      vehicle_brand: textField({ max: MAX_LENGTHS.vehicle_brand }),
      reason: choice(rules.reasons, MESSAGES.reason),
      plate_quantity: z.number(),
    })
    .superRefine((card, context) => {
      const formatError = card.plate_number.trim() ? plateFormatError(card.plate_number, card.vehicle_type) : null;
      if (formatError) context.addIssue({ code: "custom", path: ["plate_number"], message: formatError });
      const max = maxPlatesFor(rules, card.vehicle_type);
      if (!Number.isInteger(card.plate_quantity) || card.plate_quantity < 1 || card.plate_quantity > max) {
        context.addIssue({ code: "custom", path: ["plate_quantity"], message: quantityMessage(max) });
      }
    });

/** The card fields that can't repeat in one declaration, and how each is compared. */
export const UNIQUE_CARD_FIELDS = {
  plate_number: normalizePlate,
  transit_license: (text: string) => text.trim().toUpperCase(),
} as const;

/**
 * The whole form, equal in effect to declaration_errors in
 * app/declarations/service.py for the fields of Datos and Vehículos.
 */
export function declarationFormSchema(rules: DeclarationRules) {
  return z.object({
    acting_as: choice(
      ACTING_AS_CHOICES.map((option) => option.value),
      MESSAGES.acting_as,
    ),
    declarant: declarantSchema(rules),
    accept_data_policy: z.boolean().refine((accepted) => accepted, MESSAGES.accept_data_policy),
    marketing_consent: choice([rules.marketing.choice_yes, rules.marketing.choice_no], MESSAGES.marketing_consent),
    cards: z
      .array(cardSchema(rules))
      .min(1, MESSAGES.no_cards)
      .max(rules.max_cards, tooManyCardsMessage(rules.max_cards))
      .superRefine((cards, context) => {
        for (const [field, keyOf] of Object.entries(UNIQUE_CARD_FIELDS)) {
          const firstCard = new Map<string, number>();
          cards.forEach((card, position) => {
            const key = keyOf(card[field as keyof typeof UNIQUE_CARD_FIELDS]);
            if (!key) return;
            const first = firstCard.get(key);
            if (first === undefined) firstCard.set(key, position + 1);
            else context.addIssue({ code: "custom", path: [position, field], message: repeatedMessage(first) });
          });
        }
      }),
  });
}

export type DeclarationFormValues = z.input<ReturnType<typeof declarationFormSchema>>;
export type DeclarationCardValues = DeclarationFormValues["cards"][number];

export function emptyCard(index: number): DeclarationCardValues {
  return {
    index,
    vehicle_type: "",
    plate_number: "",
    transit_license: "",
    engine_number: "",
    chassis_number: "",
    registered_in: "",
    vehicle_brand: "",
    reason: "",
    plate_quantity: 1,
  };
}

/** The highest live index + 1, as today's form numbers a new card. */
export function nextCardIndex(cards: readonly Pick<DeclarationCardValues, "index">[]): number {
  return Math.max(-1, ...cards.map((card) => card.index)) + 1;
}

export function emptyFormValues(): DeclarationFormValues {
  return {
    acting_as: "",
    declarant: {
      name: "",
      document_type: "",
      document_number: "",
      address: "",
      neighborhood: "",
      municipality: "",
      phone: "",
      email: "",
    },
    accept_data_policy: false,
    marketing_consent: "",
    cards: [emptyCard(0)],
  };
}
