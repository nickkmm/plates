import { z } from "zod";
import type { components } from "@/lib/api/schema";
import type { ApiError } from "@/lib/api/errors";
import { foldText, normalizePlate } from "@/lib/format";

export type Declaration = components["schemas"]["DeclarationOut"];
export type DeclarationCard = components["schemas"]["DeclarationCardOut"];
export type DeclarationSummary = components["schemas"]["DeclarationSummaryOut"];
export type DeclarationList = components["schemas"]["DeclarationList"];
export type StageCounts = components["schemas"]["StageCountsOut"];
export type Person = components["schemas"]["PersonOut"];
export type AttendedOrder = components["schemas"]["AttendedOrderOut"];

/** The stage tabs in order: STAGES in app/declarations/repository.py, then "all". */
export const STAGES = ["to_review", "awaiting_notarization", "ready", "attended", "rejected", "all"] as const;
export type Stage = (typeof STAGES)[number];

export const REASONS = ["all", "loss", "deterioration"] as const;
export type Reason = (typeof REASONS)[number];

/** GET /api/declarations filters; the counts ignore reason and q. */
export type DeclarationFilters = { stage: Stage; reason: Reason; q: string };

/** The work queue: the default tab, also read by the sidebar count. */
export const DEFAULT_FILTERS: DeclarationFilters = { stage: "to_review", reason: "all", q: "" };

// The tab labels, as the retired STAGE_FILTERS of app/declarations/routes.py.
export const STAGE_TAB_LABELS: Record<Stage, string> = {
  to_review: "Por revisar",
  awaiting_notarization: "Falta autenticación",
  ready: "Lista para pedido",
  attended: "Atendidas",
  rejected: "Rechazadas",
  all: "Todas",
};

// One declaration's badge (the retired STAGE_LABELS): singular.
export const STAGE_LABELS: Record<string, string> = {
  to_review: "Por revisar",
  awaiting_notarization: "Falta autenticación",
  ready: "Lista para pedido",
  attended: "Atendida",
  rejected: "Rechazada",
};

export const STAGE_TONES: Record<string, "neutral" | "success" | "warning" | "danger" | "info"> = {
  to_review: "warning",
  awaiting_notarization: "danger",
  ready: "success",
  attended: "info",
  rejected: "neutral",
};

export const REASON_LABELS: Record<Reason, string> = {
  all: "Todos",
  loss: "Pérdida",
  deterioration: "Deterioro",
};

// The review flags (FLAG_* in app/declarations/repository.py).
export const FLAG_LABELS: Record<string, string> = {
  plate_made_recently: "Placa reciente",
  card_other_owner: "Tarjeta de otro dueño",
  card_data_mismatch: "Datos no cuadran",
  customer_type_mismatch: "Tipo de cliente",
  customer_document_mismatch: "Documento distinto",
};

/** REASON_LOSS in app/declarations/repository.py. */
export const REASON_LOSS = "PÉRDIDA";

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}

/** A flag's label; an unknown code is shown as is. */
export function flagLabel(code: string): string {
  return FLAG_LABELS[code] ?? code;
}

/** "1 tarjeta", "2 tarjetas". */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "2 pérdida, 1 deterioro": the cards per reason, PÉRDIDA first (the API's order). */
export function reasonsText(reasons: readonly { reason: string; count: number }[]): string {
  return reasons.map((r) => `${r.count} ${r.reason.toLowerCase()}`).join(", ");
}

/** "en la tarjeta 2", "en las tarjetas 1 y 3". */
export function flaggedCardsText(numbers: readonly number[]): string {
  if (numbers.length === 1) return `en la tarjeta ${numbers[0]}`;
  return `en las tarjetas ${numbers.slice(0, -1).join(", ")} y ${numbers.at(-1)}`;
}

/**
 * The declaration to open after reviewing `reviewed`: the pending one after it
 * in `queue` (the to_review ids of the list shown when the review started),
 * else the first other one, else null.
 */
export function nextPendingId(queue: readonly number[], reviewed: number): number | null {
  const index = queue.indexOf(reviewed);
  const after = index >= 0 ? queue.slice(index + 1) : [];
  return after[0] ?? queue.find((id) => id !== reviewed) ?? null;
}

// MSG_NOTE_REQUIRED in app/declarations/api.py.
export const NOTE_REQUIRED_MESSAGE = "Escribe una nota explicando el rechazo.";

export const rejectFormSchema = z.object({
  note: z.string().trim().min(1, NOTE_REQUIRED_MESSAGE),
});
export type RejectFormInput = z.input<typeof rejectFormSchema>;
export type RejectFormValues = z.output<typeof rejectFormSchema>;

// --- The public form (/declaration) ---

export type DeclarationFormOptions = components["schemas"]["DeclarationFormOut"];

/** What the rules need of the options of GET /api/public/declaration-form. */
export type DeclarationRules = Pick<
  DeclarationFormOptions,
  "document_types" | "reasons" | "vehicle_types" | "cities" | "max_plates_by_type" | "max_cards" | "marketing"
>;

// The public form is only for people who declare for themselves: the server
// refuses a GESTOR (app/declarations/submission.py).
export const ACTING_AS_CHOICES = [
  { value: "PROPIETARIO", label: "Propietario (tarjeta de propiedad)" },
  { value: "POSEEDOR", label: "Poseedor" },
] as const;

const FORM_REASON_LABELS: Readonly<Record<string, string>> = {
  DETERIORO: "Deterioro de las placas",
  [REASON_LOSS]: "Pérdida o hurto de las placas",
};

export function reasonLabel(reason: string): string {
  return FORM_REASON_LABELS[reason] ?? reason;
}

/** The photos of the declarant's cédula and of each card, by the end of their field name. */
export const DECLARANT_PHOTO_LABELS = {
  declarant_id_front: "Cédula (frente)",
  declarant_id_back: "Cédula (atrás)",
} as const;
export const CARD_PHOTO_LABELS = {
  front: "Tarjeta de propiedad (frente)",
  back: "Tarjeta de propiedad (atrás)",
  used_plates: "Placas usadas",
} as const;

// The longest text each field takes.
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
  phone_format: "Escribe un teléfono de 10 números, por ejemplo 3001234567.",
  city_unknown: "Esa ciudad no está en la lista. Escribe las primeras letras y elígela.",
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

function cityCheck(cities: readonly string[]) {
  const listed = new Set(cities.map(foldText));
  return (text: string) => (listed.has(foldText(text)) ? null : MESSAGES.city_unknown);
}

function phoneError(text: string): string | null {
  const digits = text.replace(/\D/g, "").replace(/^57(?=\d{10}$)/, "");
  const isForeign = text.startsWith("+") && !text.startsWith("+57") && digits.length >= 8 && digits.length <= 15;
  return isForeign || /^(3\d{9}|60\d{8})$/.test(digits) ? null : MESSAGES.phone_format;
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
    municipality: textField({ max: MAX_LENGTHS.municipality, required: MESSAGES.municipality, check: cityCheck(rules.cities) }),
    phone: textField({ max: MAX_LENGTHS.phone, required: MESSAGES.phone, check: phoneError }),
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
      registered_in: textField({ max: MAX_LENGTHS.registered_in, required: MESSAGES.registered_in, check: cityCheck(rules.cities) }),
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
export type CustomerChoice = components["schemas"]["CustomerChoiceIn"];

const repeatedDocumentSchema = z.object({
  person: z.object({ name: z.string(), document_number: z.string() }),
  customers: z.array(z.object({
    id: z.number().nullable(),
    name: z.string(),
    company: z.object({ id: z.number(), name: z.string() }).nullable(),
  })).min(1),
});
export type RepeatedDocument = z.infer<typeof repeatedDocumentSchema>;
export type RepeatedDocumentAnswer = Pick<CustomerChoice, "customer_name" | "parent_customer_id">;

export function repeatedDocumentOf(error: ApiError): RepeatedDocument | null {
  if (error.code !== "customer_document_exists") return null;
  return repeatedDocumentSchema.safeParse(error.details).data ?? null;
}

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