import { CARD_FIELDS, DECLARANT_FIELDS, type DeclarationField, type StepId } from "@/features/declarations/steps";

export type DeclarationFormError = {
  /** The step that shows it, or null for a general message. */
  step: StepId | null;
  /** The form field it goes under, or null when no field owns it. */
  field: DeclarationField | null;
  message: string;
};

const CARD_KEY = /^card_(\d+)_(.+)$/;
const CARD_PREFIX = /^Tarjeta \d+: /;

const STEP_OF_KEY: Readonly<Record<string, StepId>> = {
  cards: "vehicles",
  declarant_id_front: "photos",
  declarant_id_back: "photos",
  signature: "signature",
  accept_terms: "signature",
};
const PHOTO_STEP_CARD_KEYS = ["front", "back", "used_plates", "plates_lost"];

function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return (values as readonly string[]).includes(value);
}

function locate(key: string, cardIndices: readonly number[]): Omit<DeclarationFormError, "message"> {
  if (key === "acting_as" || key === "accept_data_policy" || key === "marketing_consent") {
    return { step: "data", field: key };
  }
  if (Object.hasOwn(STEP_OF_KEY, key)) return { step: STEP_OF_KEY[key], field: null };

  const declarantField = key.startsWith("declarant_") ? key.slice("declarant_".length) : "";
  if (isOneOf(DECLARANT_FIELDS, declarantField)) return { step: "data", field: `declarant.${declarantField}` };

  const [, index, cardField = ""] = CARD_KEY.exec(key) ?? [];
  // The server names a card by the index the browser sent, not by its position.
  const position = index === undefined ? -1 : cardIndices.indexOf(Number(index));
  if (position >= 0 && isOneOf(CARD_FIELDS, cardField)) {
    return { step: "vehicles", field: `cards.${position}.${cardField}` };
  }
  if (position >= 0 && isOneOf(PHOTO_STEP_CARD_KEYS, cardField)) return { step: "photos", field: null };
  return { step: null, field: null };
}

/**
 * Where each entry of an API `fields` object goes (docs/WEB.md, "Public
 * declaration endpoints"). `cardIndices` are the live cards' indices, in
 * order. Nothing is dropped: an unknown key, or a card that no longer exists,
 * comes back as a general message.
 */
export function mapServerErrors(
  fields: Readonly<Record<string, string>>,
  cardIndices: readonly number[],
): DeclarationFormError[] {
  return Object.entries(fields).map(([key, message]) => {
    const place = locate(key, cardIndices);
    // Under a card's own field the number of the card is noise.
    return { ...place, message: place.field?.startsWith("cards.") ? message.replace(CARD_PREFIX, "") : message };
  });
}
