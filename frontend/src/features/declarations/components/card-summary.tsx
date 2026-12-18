import { Plate } from "@/components/plate";
import { FactList } from "@/features/declarations/components/fact-list";
import { type DeclarationCardValues, reasonLabel } from "@/features/declarations/schemas";

type CardSummaryProps = {
  /** The card's place in the form, from 1. */
  number: number;
  card: DeclarationCardValues;
  platesLost: boolean;
};

export function CardSummary({ number, card, platesLost }: CardSummaryProps) {
  return (
    <div className="flex flex-col gap-3 border-t pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm leading-tight">Tarjeta de propiedad {number}</h4>
        <Plate number={card.plate_number} type={card.vehicle_type} />
      </div>
      <FactList
        facts={[
          { label: "Tipo de vehículo", value: card.vehicle_type },
          { label: "Motivo de la solicitud", value: reasonLabel(card.reason) },
          { label: "Cantidad de placas", value: card.plate_quantity },
          ...(platesLost ? [{ label: "Placas usadas", value: "Perdí mis placas" }] : []),
          { label: "Licencia de tránsito No.", value: card.transit_license },
          { label: "No. Motor", value: card.engine_number },
          { label: "No. Chasis", value: card.chassis_number },
          { label: "Matriculado en", value: card.registered_in },
          { label: "Marca", value: card.vehicle_brand },
        ]}
      />
    </div>
  );
}
