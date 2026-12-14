import { z } from "zod";
import type { components } from "@/lib/api/schema";

export type Inventory = components["schemas"]["InventoryOut"];
export type InventoryMaterial = components["schemas"]["InventoryMaterialOut"];
export type BlankPreparation = components["schemas"]["BlankPreparationOut"];
export type BlankPreparationCreate = components["schemas"]["BlankPreparationCreate"];

// INVENTORY_CATEGORIES in app/shared/normalize.py: the materials an
// Alistamiento may take, stored and shown in capitals.
export const INVENTORY_CATEGORIES = ["CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"] as const;

// The messages and limits of app/inventory/service.py.
export const CATEGORY_REQUIRED_MESSAGE = "Elige la categoría.";
export const CATEGORY_UNKNOWN_MESSAGE = "Elige una categoría de la lista.";
export const QUANTITY_REQUIRED_MESSAGE = "Escribe la cantidad.";
export const QUANTITY_NOT_INTEGER_MESSAGE = "La cantidad tiene que ser un número entero.";
export const QUANTITY_NOT_POSITIVE_MESSAGE = "La cantidad tiene que ser mayor que cero.";
export const QUANTITY_TOO_HIGH_MESSAGE = "La cantidad es demasiado alta.";
export const PREP_DATE_INVALID_MESSAGE = "Escribe una fecha válida.";
export const PREPARED_BY_TOO_LONG_MESSAGE = "El nombre es demasiado largo.";
export const MAX_QUANTITY = 100_000;
export const MAX_PREPARED_BY_LENGTH = 100;

function quantityError(text: string): string | null {
  if (text === "") return QUANTITY_REQUIRED_MESSAGE;
  if (!/^-?\d+$/.test(text)) return QUANTITY_NOT_INTEGER_MESSAGE;
  const quantity = Number(text);
  if (quantity < 1) return QUANTITY_NOT_POSITIVE_MESSAGE;
  if (quantity > MAX_QUANTITY) return QUANTITY_TOO_HIGH_MESSAGE;
  return null;
}

// A real calendar day: "2026-02-30" is refused, as date.fromisoformat does.
function isIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// Every field is the text of its control; an empty select or date is "".
export const blankPreparationFormSchema = z.object({
  category: z
    .string()
    .refine((value) => value !== "", CATEGORY_REQUIRED_MESSAGE)
    .refine((value) => value === "" || (INVENTORY_CATEGORIES as readonly string[]).includes(value), CATEGORY_UNKNOWN_MESSAGE),
  quantity: z
    .string()
    .trim()
    .superRefine((value, context) => {
      const message = quantityError(value);
      if (message) context.addIssue({ code: "custom", message });
    })
    .transform(Number),
  prep_date: z
    .string()
    .trim()
    .refine((value) => value === "" || isIsoDate(value), PREP_DATE_INVALID_MESSAGE),
  prepared_by: z.string().trim().max(MAX_PREPARED_BY_LENGTH, PREPARED_BY_TOO_LONG_MESSAGE),
});

export type BlankPreparationFormInput = z.input<typeof blankPreparationFormSchema>;
export type BlankPreparationFormValues = z.output<typeof blankPreparationFormSchema>;
export type BlankPreparationField = keyof BlankPreparationFormInput;

export const BLANK_PREPARATION_FIELDS = Object.keys(blankPreparationFormSchema.shape) as BlankPreparationField[];

/** An empty form: no category chosen, the date today (Bogota). */
export function emptyFormValues(today: string): BlankPreparationFormInput {
  return { category: "", quantity: "", prep_date: today, prepared_by: "" };
}

/** The POST body: a blank date or name is null. */
export function toCreateBody(values: BlankPreparationFormValues): BlankPreparationCreate {
  return {
    category: values.category,
    quantity: values.quantity,
    prep_date: values.prep_date || null,
    prepared_by: values.prepared_by || null,
  };
}

/** How much of the prepared material was consumed, in whole percent; 0 when nothing was prepared. */
export function consumedPercent(prepared: number, consumed: number): number {
  return prepared > 0 ? Math.round((100 * consumed) / prepared) : 0;
}

/** The label under the ORNAMENTAL count: "placa hecha" for 1, "placas hechas" otherwise. */
export function platesMadeLabel(count: number): string {
  return count === 1 ? "placa hecha" : "placas hechas";
}
