"use client";

import { useWatch } from "react-hook-form";
import { DECLARANT_PHOTO_KEYS } from "@/features/declarations/attachments";
import { CardPhotos } from "@/features/declarations/components/card-photos";
import { PhotoSlot } from "@/features/declarations/components/photo-slot";
import { StepHeading } from "@/features/declarations/components/step-heading";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { DECLARANT_PHOTO_LABELS } from "@/features/declarations/schemas";

const TITLE_ID = "declarant-photos";

export function PhotosStep() {
  const { control } = useDeclarationForm();
  const cards = useWatch({ control, name: "cards" });

  return (
    <>
      <div className="flex flex-col gap-2">
        <StepHeading>Fotos</StepHeading>
        <p className="leading-normal text-muted-foreground">Cada foto debe verse completa y con los datos legibles.</p>
      </div>
      <section aria-labelledby={TITLE_ID} className="flex flex-col gap-5 rounded-xl border bg-card p-4">
        <h3 id={TITLE_ID} className="text-base leading-tight">
          Tu cédula
        </h3>
        <div className="grid items-start gap-5 sm:grid-cols-2">
          {DECLARANT_PHOTO_KEYS.map((key) => (
            <PhotoSlot key={key} photoKey={key} label={DECLARANT_PHOTO_LABELS[key]} />
          ))}
        </div>
      </section>
      {cards.map((card, position) => (
        <CardPhotos key={card.index} number={position + 1} card={card} />
      ))}
    </>
  );
}
