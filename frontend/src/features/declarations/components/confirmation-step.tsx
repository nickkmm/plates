"use client";

import { useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { CardSummary } from "@/features/declarations/components/card-summary";
import { DeclarantSummary } from "@/features/declarations/components/declarant-summary";
import { DetailSection } from "@/features/declarations/components/detail-section";
import { PhotosSummary } from "@/features/declarations/components/photos-summary";
import { PlatesTotal } from "@/features/declarations/components/plates-total";
import { SignatureImage } from "@/features/declarations/components/signature-image";
import { StepHeading } from "@/features/declarations/components/step-heading";
import { useAttachments } from "@/features/declarations/context/attachments-context";
import { useDeclarationForm, useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";
import type { DeclarationRules } from "@/features/declarations/schemas";
import type { StepId } from "@/features/declarations/steps";

type ConfirmationStepProps = Pick<DeclarationRules, "marketing"> & {
  /** Nothing can be corrected while the declaration is being sent. */
  sending: boolean;
};

export function ConfirmationStep({ marketing, sending }: ConfirmationStepProps) {
  const { control } = useDeclarationForm();
  const { openStep } = useDeclarationProgress();
  const { photos, platesLost, signature } = useAttachments();
  const cards = useWatch({ control, name: "cards" });

  const correct = (step: StepId, label: string) => (
    <Button type="button" variant="ghost" disabled={sending} onClick={() => openStep(step)}>
      {label}
    </Button>
  );

  return (
    <>
      <div className="flex flex-col gap-2">
        <StepHeading>Confirmación</StepHeading>
        <p className="leading-normal text-muted-foreground">Revisa tu declaración antes de enviarla.</p>
      </div>
      <DetailSection id="summary-data" title="Datos" action={correct("data", "Corregir datos")}>
        <DeclarantSummary marketing={marketing} />
      </DetailSection>
      <DetailSection id="summary-vehicles" title="Vehículos" action={correct("vehicles", "Corregir vehículos")}>
        {cards.map((card, position) => (
          <CardSummary key={card.index} number={position + 1} card={card} platesLost={platesLost.has(card.index)} />
        ))}
      </DetailSection>
      <DetailSection id="summary-photos" title="Fotos" action={correct("photos", "Corregir fotos")}>
        <PhotosSummary cardIndices={cards.map((card) => card.index)} photos={photos} />
      </DetailSection>
      <DetailSection id="summary-signature" title="Firma" action={correct("signature", "Corregir firma")}>
        {signature && <SignatureImage src={signature} />}
        <p className="text-sm leading-normal text-muted-foreground">Leíste el aviso legal y aceptaste la declaración.</p>
      </DetailSection>
      <PlatesTotal />
    </>
  );
}
