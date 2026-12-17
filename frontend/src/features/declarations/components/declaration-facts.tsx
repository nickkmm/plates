import { CustomerName } from "@/features/declarations/components/customer-name";
import { DetailSection } from "@/features/declarations/components/detail-section";
import { FactList } from "@/features/declarations/components/fact-list";
import { PersonFacts } from "@/features/declarations/components/person-facts";
import type { Declaration } from "@/features/declarations/schemas";
import { formatDateTime } from "@/lib/format";

type DeclarationFactsProps = {
  declaration: Declaration;
  /** customers.manage: the gestor links to /customers. */
  canOpenCustomers: boolean;
};

function marketing(value: boolean | null): string {
  if (value === null) return "No registrada";
  return value ? "Sí" : "No";
}

// The Declaración and Declarante sections.
export function DeclarationFacts({ declaration, canOpenCustomers }: DeclarationFactsProps) {
  const policy = declaration.accepted_data_policy_at;
  return (
    <>
      <DetailSection title="Declaración">
        <FactList
          facts={[
            { label: "Fecha de envío", value: formatDateTime(declaration.created_at) },
            { label: "Actúa como", value: declaration.acting_as },
            { label: "Tarjetas de propiedad", value: String(declaration.cards.length) },
            { label: "Total de placas", value: String(declaration.plate_total) },
            { label: "Tratamiento de datos", value: policy ? `Autorizado el ${formatDateTime(policy)}` : "No registrada" },
            { label: "Información comercial", value: marketing(declaration.accepts_marketing) },
          ]}
        />
      </DetailSection>
      <DetailSection title="Declarante">
        <PersonFacts person={declaration.declarant} />
        {declaration.gestor && (
          <p className="text-sm text-muted-foreground">
            Gestor creado o enlazado al aprobar:{" "}
            <span className="text-foreground">
              <CustomerName customer={declaration.gestor} linked={canOpenCustomers} />
            </span>
          </p>
        )}
      </DetailSection>
    </>
  );
}
