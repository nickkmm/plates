"use client";

import { Plate } from "@/components/plate";
import { Checkbox } from "@/components/ui/checkbox";
import { cardPhotoKey } from "@/features/declarations/attachments";
import { PhotoSlot } from "@/features/declarations/components/photo-slot";
import { useAttachmentActions, useAttachments } from "@/features/declarations/context/attachments-context";
import { CARD_PHOTO_LABELS, type DeclarationCardValues } from "@/features/declarations/schemas";

type CardPhotosProps = {
  /** The card's place in the form, from 1. */
  number: number;
  card: DeclarationCardValues;
};

export function CardPhotos({ number, card }: CardPhotosProps) {
  const { platesLost } = useAttachments();
  const { setPlatesLost } = useAttachmentActions();
  const { index } = card;
  const titleId = `card-photos-${index}`;
  const lostId = `card_${index}_plates_lost`;
  const lost = platesLost.has(index);

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-5 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className="text-base leading-tight">
          Tarjeta de propiedad {number}
        </h3>
        <Plate number={card.plate_number} type={card.vehicle_type} />
      </div>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <PhotoSlot photoKey={cardPhotoKey(index, "front")} label={CARD_PHOTO_LABELS.front} />
        <PhotoSlot photoKey={cardPhotoKey(index, "back")} label={CARD_PHOTO_LABELS.back} />
      </div>
      <div className="flex flex-col gap-2 border-t pt-3">
        <label htmlFor={lostId} className="flex min-h-11 items-center gap-3 leading-normal">
          <Checkbox
            id={lostId}
            checked={lost}
            onCheckedChange={(checked) => setPlatesLost(index, checked === true)}
            className="size-5 bg-card"
          />
          Perdí mis placas
        </label>
        {!lost && (
          <PhotoSlot
            photoKey={cardPhotoKey(index, "used_plates")}
            label={CARD_PHOTO_LABELS.used_plates}
            hint="Muestra las placas que vas a entregar. Si las perdiste, marca Perdí mis placas."
          />
        )}
      </div>
    </section>
  );
}
