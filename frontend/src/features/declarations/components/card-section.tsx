import { useId } from "react";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { Plate } from "@/components/plate";
import { StatusBadge } from "@/components/status-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { CardOwner } from "@/features/declarations/components/card-owner";
import { DetailSection } from "@/features/declarations/components/detail-section";
import { FactList } from "@/features/declarations/components/fact-list";
import { type DeclarationCard, REASON_LOSS, flagLabel } from "@/features/declarations/schemas";

export type ReassignControl = { checked: boolean; onChange: (checked: boolean) => void; disabled: boolean };

type CardSectionProps = {
  card: DeclarationCard;
  /** How many cards the declaration has. */
  total: number;
  anchor: string;
  pending: boolean;
  /** GESTOR: each card carries its own owner's data. */
  gestor: boolean;
  canOpenCustomers: boolean;
  /** Set when the card may move to the declared owner (can_reassign). */
  reassign?: ReassignControl;
};

// One ownership card: its plate and flags, what explains each flag while
// pending, its data, photos and owner, and what the approval linked.
export function CardSection({ card, total, anchor, pending, gestor, canOpenCustomers, reassign }: CardSectionProps) {
  const reassignId = useId();
  const name = `Tarjeta ${card.number}`;
  const photos = [
    { url: card.photos.front, label: `${name}, frente` },
    { url: card.photos.back, label: `${name}, atrás` },
    { url: card.photos.used_plates, label: `${name}, placas usadas` },
  ].filter((photo): photo is { url: string; label: string } => photo.url !== null);
  const flagged = pending && card.review_flags.length > 0;
  return (
    <DetailSection
      id={anchor}
      highlighted={flagged}
      title={
        <span className="flex flex-wrap items-center gap-2">
          Tarjeta de propiedad {card.number} de {total}
          {card.plate_number && <Plate number={card.plate_number} type={card.vehicle_type ?? ""} />}
          {card.review_flags.map((flag) => (
            <StatusBadge key={flag} tone="warning" label={flagLabel(flag)} />
          ))}
        </span>
      }
    >
      {pending &&
        card.flag_details.map((detail) => (
          <div key={detail.flag} className="flex flex-col gap-1 rounded-md bg-warning-tint p-3 text-sm text-foreground">
            <h4 className="font-semibold">{detail.title}</h4>
            <ul className="list-disc pl-5">
              {detail.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      <FactList
        facts={[
          {
            label: "Motivo",
            value: card.reason && <StatusBadge tone={card.reason === REASON_LOSS ? "danger" : "neutral"} label={card.reason} />,
          },
          { label: "Cantidad de placas", value: String(card.plate_quantity) },
          { label: "Licencia de tránsito", value: card.transit_license },
          { label: "Tipo de vehículo", value: card.vehicle_type },
          { label: "Matriculado en", value: card.registered_in },
          { label: "Marca", value: card.vehicle_brand },
          { label: "N.º de motor", value: card.engine_number },
          { label: "N.º de chasis", value: card.chassis_number },
        ]}
      />
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((photo) => (
            <PhotoThumbnail key={photo.label} src={photo.url} label={photo.label} />
          ))}
        </div>
      )}
      {card.plates_lost && (
        <p className="text-sm text-muted-foreground">Sin foto de las placas usadas: el cliente marcó «Perdí mis placas»</p>
      )}
      <CardOwner card={card} gestor={gestor} canOpenCustomers={canOpenCustomers} />
      {reassign && (
        <div className="flex items-start gap-3 rounded-md border border-warning p-3">
          <Checkbox
            id={reassignId}
            className="mt-0.5"
            checked={reassign.checked}
            disabled={reassign.disabled}
            onCheckedChange={(checked) => reassign.onChange(checked === true)}
          />
          <Label htmlFor={reassignId} className="leading-normal font-normal">
            Reasignar esta tarjeta: moverla del cliente actual al propietario declarado
          </Label>
        </div>
      )}
    </DetailSection>
  );
}
