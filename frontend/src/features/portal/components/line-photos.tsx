"use client";

import { CameraIcon, ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LinePhotoField } from "@/features/portal/components/line-photo-field";
import type { PedidoLine } from "@/features/portal/schemas";
import { CARD_SIDES, countCardPhotos } from "@/lib/card-photos";
import { formatPlate } from "@/lib/format";
import { cn } from "@/lib/utils";

const TOGGLE_LABELS = ["Agregar tarjeta", "Tarjeta, 1 foto", "Tarjeta, 2 fotos"];

type LinePhotosProps = { line: PedidoLine; editing: boolean };

export function LinePhotos({ line, editing }: LinePhotosProps) {
  const [open, setOpen] = useState(false);
  const count = countCardPhotos(line.photos);
  const label = TOGGLE_LABELS[count];
  const pinned = editing && count > 0;
  const shown = open || pinned;
  const panelId = `line-${line.id}-photos`;

  return (
    <div className="@container flex flex-col items-start gap-3">
      {!pinned && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={shown}
          aria-controls={panelId}
          aria-label={`${label}, placa ${formatPlate(line.plate_number ?? "")}`}
          onClick={() => setOpen(!open)}
        >
          <CameraIcon aria-hidden="true" />
          {label}
          <ChevronDownIcon aria-hidden="true" className={cn(shown && "rotate-180")} />
        </Button>
      )}
      <div id={panelId} hidden={!shown} className={cn("w-full gap-5 @xl:grid-cols-2", shown && "grid")}>
        {CARD_SIDES.map((side) => (
          <LinePhotoField key={side} line={line} side={side} />
        ))}
      </div>
    </div>
  );
}
