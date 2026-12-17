"use client";

import { useWatch } from "react-hook-form";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";

export function PlatesTotal() {
  const { control } = useDeclarationForm();
  const cards = useWatch({ control, name: "cards" });
  const total = cards.reduce((sum, card) => sum + card.plate_quantity, 0);

  return (
    <p className="flex items-baseline justify-between gap-3 border-t pt-4 leading-normal">
      <span id="plates-total-label">Total de placas a fabricar</span>
      <output aria-live="polite" aria-labelledby="plates-total-label" className="text-2xl leading-tight font-semibold tabular-nums">
        {total}
      </output>
    </p>
  );
}
