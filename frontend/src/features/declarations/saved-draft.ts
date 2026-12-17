import { z } from "zod";
import {
  ACTING_AS_CHOICES,
  type DeclarationFormValues,
  type DeclarationRules,
  emptyFormValues,
  maxPlatesFor,
} from "@/features/declarations/schemas";

export const SAVED_DRAFT_KEY = "declaration.draft";
// Raise it when the shape below changes: an older draft is then discarded.
const SAVED_DRAFT_VERSION = 1;

// The only things kept on the device. The consents, the form token, the
// photos and the signature are never part of it: a key that is not here is
// stripped before writing and ignored when reading.
const savedDraftSchema = z.object({
  version: z.literal(SAVED_DRAFT_VERSION),
  acting_as: z.string(),
  declarant: z.object({
    name: z.string(),
    document_type: z.string(),
    document_number: z.string(),
    address: z.string(),
    neighborhood: z.string(),
    municipality: z.string(),
    phone: z.string(),
    email: z.string(),
  }),
  cards: z
    .array(
      z.object({
        index: z.number().int().min(0).max(999_999),
        vehicle_type: z.string(),
        plate_number: z.string(),
        transit_license: z.string(),
        engine_number: z.string(),
        chassis_number: z.string(),
        registered_in: z.string(),
        vehicle_brand: z.string(),
        reason: z.string(),
        plate_quantity: z.number().int().min(1),
      }),
    )
    .min(1)
    .refine((cards) => new Set(cards.map((card) => card.index)).size === cards.length),
});

/** The text saved for a form, or null when the values can't be saved. */
export function serializeDraft(values: DeclarationFormValues): string | null {
  const draft = savedDraftSchema.safeParse({ ...values, version: SAVED_DRAFT_VERSION });
  return draft.success ? JSON.stringify(draft.data) : null;
}

/** The form of a saved text, with the consents unanswered, or null when it can't be used. */
export function parseDraft(text: string | null, rules: DeclarationRules): DeclarationFormValues | null {
  if (text === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const draft = savedDraftSchema.safeParse(json);
  if (!draft.success) return null;

  const { acting_as, declarant, cards } = draft.data;
  const offered = (options: readonly string[], value: string) => (options.includes(value) ? value : "");
  return {
    ...emptyFormValues(),
    acting_as: offered(
      ACTING_AS_CHOICES.map((option) => option.value),
      acting_as,
    ),
    declarant: { ...declarant, document_type: offered(rules.document_types, declarant.document_type) },
    cards: cards.slice(0, rules.max_cards).map((card) => {
      const vehicleType = offered(rules.vehicle_types, card.vehicle_type);
      return {
        ...card,
        vehicle_type: vehicleType,
        reason: offered(rules.reasons, card.reason),
        plate_quantity: Math.min(card.plate_quantity, maxPlatesFor(rules, vehicleType)),
      };
    }),
  };
}

export function readDraft(rules: DeclarationRules): DeclarationFormValues | null {
  try {
    const draft = parseDraft(window.localStorage.getItem(SAVED_DRAFT_KEY), rules);
    // Nothing of a draft that can't be used stays on the device.
    if (!draft) window.localStorage.removeItem(SAVED_DRAFT_KEY);
    return draft;
  } catch {
    // Storage blocked (private mode, a policy): the form works without saving.
    return null;
  }
}

function writeDraft(text: string | null) {
  try {
    if (text === null) window.localStorage.removeItem(SAVED_DRAFT_KEY);
    else window.localStorage.setItem(SAVED_DRAFT_KEY, text);
  } catch {
    // Blocked or full: same as above.
  }
}

export type DraftStore = {
  save: (values: DeclarationFormValues) => void;
  clear: (values: DeclarationFormValues) => void;
};

/**
 * Writes the draft only when what it would save changed since the last write
 * or clear, so a render or a consent never brings back a draft just cleared.
 * An empty form leaves no draft.
 */
export function createDraftStore(initial: DeclarationFormValues): DraftStore {
  const empty = serializeDraft(emptyFormValues());
  let last = serializeDraft(initial);
  return {
    save(values) {
      const text = serializeDraft(values);
      if (text === null || text === last) return;
      last = text;
      writeDraft(text === empty ? null : text);
    },
    clear(values) {
      last = serializeDraft(values);
      writeDraft(null);
    },
  };
}
