import { CustomerName } from "@/features/declarations/components/customer-name";
import { FactList } from "@/features/declarations/components/fact-list";
import { PersonFacts } from "@/features/declarations/components/person-facts";
import type { DeclarationCard } from "@/features/declarations/schemas";

type CardOwnerProps = {
  card: DeclarationCard;
  gestor: boolean;
  canOpenCustomers: boolean;
};

// The card's owner as declared and, once approved, the customer and the
// ownership card the approval created or linked.
export function CardOwner({ card, gestor, canOpenCustomers }: CardOwnerProps) {
  const ownership = card.ownership_card;
  return (
    <>
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-semibold text-foreground">
          Propietario o poseedor{card.owner_relation && `, ${card.owner_relation}`}
        </h4>
        {gestor ? <PersonFacts person={card.owner} /> : <p className="text-sm text-muted-foreground">Es el mismo declarante</p>}
      </div>
      {(card.customer || ownership) && (
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-foreground">Creado o enlazado al aprobar</h4>
          <FactList
            facts={[
              ...(card.customer
                ? [{ label: "Cliente", value: <CustomerName customer={card.customer} linked={canOpenCustomers} /> }]
                : []),
              ...(ownership
                ? [{ label: "Tarjeta de propiedad", value: `Licencia ${ownership.transit_license}, placa ${ownership.plate_number}` }]
                : []),
            ]}
          />
        </div>
      )}
    </>
  );
}
