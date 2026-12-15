import { describe, expect, it } from "vitest";
import {
  FLAG_LABELS,
  STAGE_LABELS,
  STAGE_TAB_LABELS,
  flagLabel,
  flaggedCardsText,
  nextPendingId,
  plural,
  reasonsText,
  rejectFormSchema,
  stageLabel,
} from "@/features/declarations/schemas";

describe("labels", () => {
  it("names the tabs like the retired Jinja screen, in order", () => {
    expect(Object.values(STAGE_TAB_LABELS)).toEqual([
      "Por revisar", "Falta autenticación", "Lista para pedido", "Atendidas", "Rechazadas", "Todas",
    ]);
  });

  it("uses the singular on one declaration's badge", () => {
    expect(STAGE_LABELS.attended).toBe("Atendida");
    expect(stageLabel("rejected")).toBe("Rechazada");
    expect(stageLabel("nuevo")).toBe("nuevo");
  });

  it("labels every flag and shows an unknown one as is", () => {
    expect(FLAG_LABELS).toEqual({
      plate_made_recently: "Placa reciente",
      card_other_owner: "Tarjeta de otro dueño",
      card_data_mismatch: "Datos no cuadran",
      customer_type_mismatch: "Tipo de cliente",
      customer_document_mismatch: "Documento distinto",
    });
    expect(flagLabel("new_flag")).toBe("new_flag");
  });

  it("writes real plurals and the reasons per card", () => {
    expect(plural(1, "tarjeta", "tarjetas")).toBe("1 tarjeta");
    expect(plural(3, "tarjeta", "tarjetas")).toBe("3 tarjetas");
    expect(reasonsText([{ reason: "PÉRDIDA", count: 2 }, { reason: "DETERIORO", count: 1 }])).toBe("2 pérdida, 1 deterioro");
    expect(flaggedCardsText([2])).toBe("en la tarjeta 2");
    expect(flaggedCardsText([1, 3, 4])).toBe("en las tarjetas 1, 3 y 4");
  });
});

describe("nextPendingId", () => {
  it("opens the one after the reviewed one", () => {
    expect(nextPendingId([4, 7, 9], 7)).toBe(9);
  });

  it("goes back to the first one left after the last", () => {
    expect(nextPendingId([4, 7, 9], 9)).toBe(4);
  });

  it("takes the first one when the reviewed one was not in the queue", () => {
    expect(nextPendingId([4, 7], 12)).toBe(4);
  });

  it("is null when none is left", () => {
    expect(nextPendingId([7], 7)).toBeNull();
    expect(nextPendingId([], 7)).toBeNull();
  });
});

describe("the reject reason", () => {
  it("is required and trimmed", () => {
    expect(rejectFormSchema.safeParse({ note: "   " }).error?.issues[0].message).toBe("Escribe una nota explicando el rechazo.");
    expect(rejectFormSchema.parse({ note: " datos falsos " })).toEqual({ note: "datos falsos" });
  });
});
