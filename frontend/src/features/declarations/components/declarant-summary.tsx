"use client";

import { useWatch } from "react-hook-form";
import { FactList } from "@/features/declarations/components/fact-list";
import { useDeclarationForm } from "@/features/declarations/context/declaration-form-context";
import { ACTING_AS_CHOICES, type DeclarationRules } from "@/features/declarations/schemas";

export function DeclarantSummary({ marketing }: Pick<DeclarationRules, "marketing">) {
  const { control } = useDeclarationForm();
  const [actingAs, declarant, dataPolicy, marketingConsent] = useWatch({
    control,
    name: ["acting_as", "declarant", "accept_data_policy", "marketing_consent"],
  });

  return (
    <FactList
      facts={[
        {
          label: "Calidad en la que actúas",
          value: ACTING_AS_CHOICES.find((choice) => choice.value === actingAs)?.label,
        },
        { label: "Nombre completo", value: declarant.name },
        { label: "Documento", value: `${declarant.document_type} ${declarant.document_number}` },
        { label: "Dirección de domicilio", value: declarant.address },
        { label: "Barrio", value: declarant.neighborhood },
        { label: "Municipio", value: declarant.municipality },
        { label: "Teléfono", value: declarant.phone },
        { label: "Correo electrónico", value: declarant.email },
        { label: "Tratamiento de datos", value: dataPolicy && "Autorizado" },
        { label: "Información comercial", value: marketingConsent === marketing.choice_yes ? "SÍ" : "NO" },
      ]}
    />
  );
}
