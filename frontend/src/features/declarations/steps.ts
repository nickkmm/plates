import type { FieldPath } from "react-hook-form";
import type { DeclarationFormValues } from "@/features/declarations/schemas";

export const STEPS = [
  { id: "data", label: "Datos" },
  { id: "vehicles", label: "Vehículos" },
  { id: "photos", label: "Fotos" },
  { id: "signature", label: "Firma" },
  { id: "confirmation", label: "Confirmación" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];
export type DeclarationField = FieldPath<DeclarationFormValues>;

// Each in the order the fields are drawn, so the first bad one is the one on top.
export const DECLARANT_FIELDS = [
  "name",
  "document_type",
  "document_number",
  "address",
  "neighborhood",
  "municipality",
  "phone",
  "email",
] as const satisfies readonly (keyof DeclarationFormValues["declarant"])[];

export const CARD_FIELDS = [
  "vehicle_type",
  "plate_number",
  "transit_license",
  "engine_number",
  "chassis_number",
  "registered_in",
  "vehicle_brand",
  "reason",
  "plate_quantity",
] as const satisfies readonly (keyof DeclarationFormValues["cards"][number])[];

/** The fields a step validates, in the order they are drawn. */
export function stepFields(step: StepId, cardCount: number): DeclarationField[] {
  if (step === "data") {
    return [
      "acting_as",
      ...DECLARANT_FIELDS.map((field) => `declarant.${field}` as const),
      "accept_data_policy",
      "marketing_consent",
    ];
  }
  if (step === "vehicles") {
    return Array.from({ length: cardCount }, (_, position) =>
      CARD_FIELDS.map((field) => `cards.${position}.${field}` as const),
    ).flat();
  }
  return [];
}
