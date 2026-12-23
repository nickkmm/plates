import { parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs";
import { REVIEW_TYPES } from "@/features/duplicates/cases";

export const DUPLICATES_URL_STATE = {
  plate: parseAsInteger,
  case: parseAsString,
  type: parseAsStringLiteral(REVIEW_TYPES),
};
