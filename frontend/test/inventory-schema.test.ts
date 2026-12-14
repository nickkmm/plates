import { describe, expect, it } from "vitest";
import {
  INVENTORY_CATEGORIES,
  blankPreparationFormSchema,
  consumedPercent,
  emptyFormValues,
  platesMadeLabel,
  toCreateBody,
} from "@/features/inventory";

const VALID = { category: "MOTO PARTICULAR", quantity: "250", prep_date: "2026-01-01", prepared_by: "GILMER" };

function messages(values: Record<string, string>) {
  const result = blankPreparationFormSchema.safeParse({ ...VALID, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe("blank preparation form schema", () => {
  it("has the categories of app/shared/normalize.py", () => {
    expect(INVENTORY_CATEGORIES).toEqual(["CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"]);
  });

  it("turns a valid form into the POST body", () => {
    expect(toCreateBody(blankPreparationFormSchema.parse({ ...VALID, prepared_by: "  GILMER " }))).toEqual({
      category: "MOTO PARTICULAR",
      quantity: 250,
      prep_date: "2026-01-01",
      prepared_by: "GILMER",
    });
  });

  it("sends a blank date and name as null", () => {
    expect(toCreateBody(blankPreparationFormSchema.parse({ ...VALID, prep_date: "", prepared_by: "   " }))).toEqual({
      category: "MOTO PARTICULAR",
      quantity: 250,
      prep_date: null,
      prepared_by: null,
    });
  });

  it("starts empty with today's date", () => {
    expect(emptyFormValues("2026-12-13")).toEqual({ category: "", quantity: "", prep_date: "2026-12-13", prepared_by: "" });
  });

  it.each([
    [{ category: "" }, { category: "Elige la categoría." }],
    [{ category: "ORNAMENTAL" }, { category: "Elige una categoría de la lista." }],
    [{ quantity: "" }, { quantity: "Escribe la cantidad." }],
    [{ quantity: "  " }, { quantity: "Escribe la cantidad." }],
    [{ quantity: "2.5" }, { quantity: "La cantidad tiene que ser un número entero." }],
    [{ quantity: "abc" }, { quantity: "La cantidad tiene que ser un número entero." }],
    [{ quantity: "0" }, { quantity: "La cantidad tiene que ser mayor que cero." }],
    [{ quantity: "-4" }, { quantity: "La cantidad tiene que ser mayor que cero." }],
    [{ quantity: "100001" }, { quantity: "La cantidad es demasiado alta." }],
    [{ prep_date: "2026-02-30" }, { prep_date: "Escribe una fecha válida." }],
    [{ prep_date: "01/01/2026" }, { prep_date: "Escribe una fecha válida." }],
    [{ prepared_by: "x".repeat(101) }, { prepared_by: "El nombre es demasiado largo." }],
  ])("refuses %o with the API's message", (values, expected) => {
    expect(messages(values)).toEqual(expected);
  });

  it("accepts the limits", () => {
    expect(messages({ quantity: "1" })).toEqual({});
    expect(messages({ quantity: "100000", prepared_by: "x".repeat(100) })).toEqual({});
  });
});

describe("consumedPercent", () => {
  it("is 0 when nothing was prepared", () => {
    expect(consumedPercent(0, 0)).toBe(0);
    expect(consumedPercent(0, 6)).toBe(0);
  });

  it("rounds to a whole percent and can pass 100", () => {
    expect(consumedPercent(160, 152)).toBe(95);
    expect(consumedPercent(3, 1)).toBe(33);
    expect(consumedPercent(100, 130)).toBe(130);
  });
});

describe("platesMadeLabel", () => {
  it("uses the singular only for one plate", () => {
    expect(platesMadeLabel(0)).toBe("placas hechas");
    expect(platesMadeLabel(1)).toBe("placa hecha");
    expect(platesMadeLabel(2)).toBe("placas hechas");
  });
});
