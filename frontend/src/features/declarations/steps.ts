import type { FieldPath } from "react-hook-form";
import type { AttachmentKey } from "@/features/declarations/attachments";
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
/** Anything of the form that can hold an error. */
export type ErrorField = DeclarationField | AttachmentKey;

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

export function stepPosition(step: StepId): number {
  return STEPS.findIndex(({ id }) => id === step);
}

/** Whether the error belongs to a photo, the terms or the signature. */
export function isAttachmentKey(field: ErrorField): field is AttachmentKey {
  return /^(declarant_id_|card_|accept_terms$|signature$)/.test(field);
}

/** The typed fields a step validates, in the order they are drawn. */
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
