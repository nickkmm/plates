"use client";

import { useWatch } from "react-hook-form";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { REASON_LOSS } from "@/features/declarations/schemas";

// What declaring a loss means for the customer; nothing for any other reason.
export function LossNote({ position }: { position: number }) {
  const { control } = useDeclarationForm();
  const reason = useWatch({ control, name: `cards.${position}.reason` });

  return (
    <div aria-live="polite" className="empty:hidden">
      {reason === REASON_LOSS && (
        <p className="rounded-lg border border-warning bg-warning-tint px-3 py-2.5 text-sm leading-normal">
          Si declaras pérdida, INGSE te entregará este documento en el mostrador para que lo autentiques en una notaría.
        </p>
      )}
    </div>
  );
}
