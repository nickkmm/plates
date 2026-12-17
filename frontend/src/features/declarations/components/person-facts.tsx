import { FactList } from "@/features/declarations/components/fact-list";
import type { Person } from "@/features/declarations/schemas";

// A declarant or a card's owner as declared.
export function PersonFacts({ person }: { person: Person }) {
  const document = [person.document_type, person.document_number].filter(Boolean).join(" ");
  return (
    <FactList
      facts={[
        { label: "Nombre", value: person.name },
        { label: "Documento", value: document },
        { label: "Dirección", value: person.address },
        { label: "Barrio", value: person.neighborhood },
        { label: "Municipio", value: person.municipality },
        { label: "Teléfono", value: person.phone },
        { label: "Correo", value: person.email },
      ]}
    />
  );
}
