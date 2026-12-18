"use client";

import { PlusIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { cardTitleId, OwnershipCard } from "@/features/declarations/components/ownership-card";
import { PlatesTotal } from "@/features/declarations/components/plates-total";
import { StepHeading } from "@/features/declarations/components/step-heading";
import { useAttachmentActions } from "@/features/declarations/context/attachments-context";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { useRecheckRepeated } from "@/features/declarations/hooks/use-recheck-repeated";
import { type DeclarationRules, emptyCard, nextCardIndex, tooManyCardsMessage } from "@/features/declarations/schemas";

const LIMIT_ID = "cards-limit";

export function VehiclesStep({ rules }: { rules: DeclarationRules }) {
  const { control, getValues } = useDeclarationForm();
  const { fields, append, remove } = useFieldArray({ control, name: "cards" });
  const attachments = useAttachmentActions();
  const recheckRepeated = useRecheckRepeated();
  const titleToFocus = useRef<string | null>(null);
  const atLimit = fields.length >= rules.max_cards;

  // The removed card's button had the focus: the card that took its place gets it.
  useEffect(() => {
    if (titleToFocus.current) document.getElementById(titleToFocus.current)?.focus();
    titleToFocus.current = null;
  }, [fields]);

  const addCard = () => {
    const cards = getValues("cards");
    append(emptyCard(nextCardIndex(cards)), { focusName: `cards.${cards.length}.vehicle_type` });
  };

  const removeCard = (position: number) => {
    titleToFocus.current = cardTitleId(Math.min(position, fields.length - 2));
    attachments.removeCard(getValues(`cards.${position}.index`));
    remove(position);
    recheckRepeated();
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <StepHeading>Vehículos</StepHeading>
        <p className="leading-normal text-muted-foreground">
          Agrega una tarjeta de propiedad por cada vehículo que necesite placas.
        </p>
      </div>
      {fields.map((field, position) => (
        <OwnershipCard
          key={field.id}
          position={position}
          rules={rules}
          onRemove={fields.length > 1 ? () => removeCard(position) : undefined}
        />
      ))}
      <div className="flex flex-col items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={addCard}
          disabled={atLimit}
          aria-describedby={atLimit ? LIMIT_ID : undefined}
        >
          <PlusIcon aria-hidden="true" />
          Agregar tarjeta de propiedad
        </Button>
        {atLimit && (
          <p id={LIMIT_ID} className="text-sm leading-normal text-muted-foreground">
            {tooManyCardsMessage(rules.max_cards)}
          </p>
        )}
      </div>
      <PlatesTotal />
    </>
  );
}
