import { Plate } from "@/components/plate";
import { PhotoThumbnail } from "@/components/photo-thumbnail";
import { StatusBadge } from "@/components/status-badge";
import { DetailList } from "@/features/production/components/detail-list";
import type { ProductionDeclarationCard } from "@/features/production/schemas";

type DeclarationCardDetailsProps = {
  declarationId: number;
  card: ProductionDeclarationCard;
  /** 1-based, in the declared order. */
  number: number;
};

// One ownership card of a declaration: its data and the photos it has. The
// card has no plate type, so its plate is drawn in the neutral style.
export function DeclarationCardDetails({ declarationId, card, number }: DeclarationCardDetailsProps) {
  const base = `/api/declarations/${declarationId}/cards/${card.id}/photos`;
  const name = `Tarjeta de propiedad ${number}`;
  const photos = [
    { side: "front", label: `${name}, frente`, shown: card.has_front },
    { side: "back", label: `${name}, atrás`, shown: card.has_back },
    { side: "used_plates", label: `${name}, placas usadas`, shown: card.has_used_plates },
  ].filter((photo) => photo.shown);
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <h4 className="text-sm font-semibold text-foreground">
        {name}, placa {card.plate_number}
      </h4>
      <DetailList
        items={[
          { label: "Placa", value: card.plate_number && <Plate number={card.plate_number} type="" /> },
          { label: "Tipo de vehículo", value: card.vehicle_type },
          {
            label: "Motivo",
            value: card.reason && <StatusBadge tone={card.is_loss ? "danger" : "neutral"} label={card.reason} sign={card.is_loss} />,
          },
          { label: "Cantidad de placas", value: card.plate_quantity },
          { label: "Licencia de tránsito", value: card.transit_license },
          { label: "N.º de motor", value: card.engine_number },
          { label: "N.º de chasis", value: card.chassis_number },
          { label: "Matriculado en", value: card.registered_in },
          { label: "Marca", value: card.vehicle_brand },
        ]}
      />
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {photos.map((photo) => (
            <PhotoThumbnail key={photo.side} src={`${base}/${photo.side}`} label={photo.label} />
          ))}
        </div>
      )}
    </div>
  );
}
