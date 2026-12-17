import { useCallback } from "react";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { type DeclarationFormValues, UNIQUE_CARD_FIELDS } from "@/features/declarations/schemas";

type UniqueField = keyof typeof UNIQUE_CARD_FIELDS;
export type UniqueCardFieldName = `cards.${number}.${UniqueField}`;

function typedNames(cards: DeclarationFormValues["cards"]): UniqueCardFieldName[] {
  const fields = Object.keys(UNIQUE_CARD_FIELDS) as UniqueField[];
  return cards.flatMap((card, position) =>
    fields.filter((field) => card[field].trim() !== "").map((field) => `cards.${position}.${field}` as const),
  );
}

// A plate or a transit licence is repeated or not depending on the other
// cards, so changing or removing one validates the others again. Blank ones
// are left alone: nobody has been there yet.
export function useRecheckRepeated() {
  const { getValues, trigger } = useDeclarationForm();
  return useCallback(
    (changed?: UniqueCardFieldName) => {
      const names = typedNames(getValues("cards")).filter((name) => name !== changed);
      if (names.length > 0) void trigger(names);
    },
    [getValues, trigger],
  );
}
