import { createSerializer, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";
import { REASONS, STAGES } from "@/features/declarations/schemas";

// /declarations' URL state: the stage tab, the reason, the search and the
// open declaration. A reload or a shared link restores the same screen; an
// unknown stage or reason falls back to its default.
export const DECLARATIONS_URL_STATE = {
  stage: parseAsStringLiteral(STAGES).withDefault("to_review"),
  reason: parseAsStringLiteral(REASONS).withDefault("all"),
  q: parseAsString.withDefault(""),
  declaration: parseAsInteger,
};

/** A /declarations URL with these params; defaults are left out. */
export const declarationsUrl = createSerializer(DECLARATIONS_URL_STATE);
