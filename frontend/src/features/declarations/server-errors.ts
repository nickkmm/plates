import { CARD_PHOTO_SIDES, cardPhotoKey } from "@/features/declarations/attachments";
import { CARD_FIELDS, DECLARANT_FIELDS, type ErrorField, type StepId } from "@/features/declarations/steps";

export type DeclarationFormError = {
  /** The step that shows it, or null for a general message. */
  step: StepId | null;
  /** What it goes under, or null when no field owns it. */
  field: ErrorField | null;
  message: string;
};

const CARD_KEY = /^card_(\d+)_(.+)$/;
const CARD_PREFIX = /^Tarjeta \d+: /;

function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return (values as readonly string[]).includes(value);
}

function locate(key: string, cardIndices: readonly number[]): Omit<DeclarationFormError, "message"> {
  if (key === "acting_as" || key === "accept_data_policy" || key === "marketing_consent") {
    return { step: "data", field: key };
  }
  if (key === "declarant_id_front" || key === "declarant_id_back") return { step: "photos", field: key };
  if (key === "accept_terms" || key === "signature") return { step: "signature", field: key };
  if (key === "cards") return { step: "vehicles", field: null };

  const declarantField = key.startsWith("declarant_") ? key.slice("declarant_".length) : "";
  if (isOneOf(DECLARANT_FIELDS, declarantField)) return { step: "data", field: `declarant.${declarantField}` };

  const [, index, cardField = ""] = CARD_KEY.exec(key) ?? [];
  // The server names a card by the index the browser sent, not by its position.
  const position = index === undefined ? -1 : cardIndices.indexOf(Number(index));
  if (position >= 0 && isOneOf(CARD_FIELDS, cardField)) {
    return { step: "vehicles", field: `cards.${position}.${cardField}` };
  }
  if (position >= 0 && isOneOf(CARD_PHOTO_SIDES, cardField)) {
    return { step: "photos", field: cardPhotoKey(Number(index), cardField) };
  }
  if (position >= 0 && cardField === "plates_lost") return { step: "photos", field: null };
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
    return { ...place, message: /^cards?[._]/.test(place.field ?? "") ? message.replace(CARD_PREFIX, "") : message };
  });
}
