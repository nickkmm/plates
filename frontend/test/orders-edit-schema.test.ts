import { describe, expect, it } from "vitest";
import { FULL_ORDER, orderPlate } from "@/features/orders/components/story-fixtures";
import {
  deleteDescription,
  editFieldId,
  firstInvalidField,
  newLine,
  orderEditSchema,
  placeEditErrors,
  splitBatchLine,
  toEditValues,
  toOrderUpdate,
} from "@/features/orders/order-edit-schema";

const BATCH = { ...FULL_ORDER, plates: [orderPlate(9, { plate_number: null, quantity: 3, is_batch_replacement: true, unit_price: 70000, reason: "PÉRDIDA" })] };

describe("the order edit form", () => {
  it("starts from the saved order, blanks as empty text", () => {
    const values = toEditValues({ ...FULL_ORDER, tracking_number: null });
    expect(values.payment_method).toBe("TRANSFERENCIA");
    expect(values.tracking_number).toBe("");
    expect(values.lines[2]).toMatchObject({ id: 3, plate_number: "", city: "", quantity: "1", is_plate_annulled: true });
  });

  it("sends the whole order, blanks as null, saved rows with their id and no price", () => {
    const values = toEditValues(FULL_ORDER);
    values.payment_method = "EFECTIVO";
    values.notes = "  ";
    values.lines[0].plate_type = "CARRO PÚBLICO";
    values.lines.push(newLine({ plate_type: "MOTO PARTICULAR", plate_number: "KWD91G", unit_price: 50000 }));
    values.lines.push(newLine({ plate_type: "REMOLQUE" }));
    const body = toOrderUpdate(values);
    expect(body).toMatchObject({
      order_date: "2026-12-01",
      order_number: "4127",
      requested_by: "TRANSITOS SAS",
      is_voided: false,
      payment_method: "EFECTIVO",
      notes: null,
      tracking_number: "GU-12",
    });
    expect(body.lines).toHaveLength(6);
    expect(body.lines[0]).toEqual({
      id: 1, plate_type: "CARRO PÚBLICO", plate_number: "ABC123", plate_to: null, city: "PALMIRA", quantity: 1,
      reason: null, vehicle_brand: null, is_plate_annulled: false, unit_price: null,
    });
    expect(body.lines[4]).toMatchObject({ id: null, plate_number: "KWD91G", quantity: 1, unit_price: 50000 });
    // A new row left blank takes the current tariff on the server.
    expect(body.lines[5]).toMatchObject({ id: null, plate_type: "REMOLQUE", unit_price: null });
  });

  it("splits a saved reposición batch of 3 into rows of 1 that keep the total", () => {
    const [batch] = toEditValues(BATCH).lines;
    const rows = splitBatchLine(batch);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ id: 9, quantity: "1", unit_price: 70000 });
    for (const row of rows.slice(1)) {
      expect(row).toMatchObject({
        id: null, quantity: "1", plate_number: "", plate_type: "CARRO PARTICULAR", city: "PALMIRA", reason: "PÉRDIDA",
        unit_price: 70000,
      });
    }
    const body = toOrderUpdate({ ...toEditValues(BATCH), lines: rows });
    expect(body.lines.map((line) => [line.id, line.quantity, line.unit_price])).toEqual([
      [9, 1, null],
      [null, 1, 70000],
      [null, 1, 70000],
    ]);
  });

  it("leaves a row that is not a saved batch of several as it is", () => {
    const [batch] = toEditValues(BATCH).lines;
    expect(splitBatchLine({ ...batch, quantity: "1" })).toHaveLength(1);
    expect(splitBatchLine({ ...batch, id: null })).toHaveLength(1);
    expect(splitBatchLine({ ...batch, is_batch_replacement: false })).toHaveLength(1);
  });

  it("checks the date, the required fields, the plate formats and the quantity", () => {
    const values = toEditValues(FULL_ORDER);
    values.order_date = "2026-12-20";
    values.order_number = " ";
    values.lines[0].plate_number = "123456";
    values.lines[1].quantity = "-1";
    values.lines.push(newLine());
    const result = orderEditSchema("2026-12-18").safeParse(values);
    expect(result.success).toBe(false);
    const issues = Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]));
    expect(issues).toEqual({
      order_date: "La fecha no puede ser posterior a hoy.",
      order_number: "Escribe el número del pedido.",
      "lines.0.plate_number": expect.stringContaining("no tiene el formato de CARRO PARTICULAR"),
      "lines.1.quantity": "Escribe un número entero de 0 a 100.000.",
      "lines.4.plate_type": "Elige el tipo de placa.",
    });
    expect(orderEditSchema("2026-12-18").safeParse(toEditValues(FULL_ORDER)).success).toBe(true);
  });

  it("places the API's field messages under their fields and the rest in the banner", () => {
    const placement = placeEditErrors(
      {
        "lines.1.id": "Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo.",
        "lines.0.plate_number": "La placa no tiene el formato.",
        requested_by: "Revisa ese campo.",
        "lines.9.city": "Fuera de la lista.",
      },
      4,
    );
    expect(placement.placed).toEqual([
      ["requested_by", "Revisa ese campo."],
      ["lines.0.plate_number", "La placa no tiene el formato."],
    ]);
    expect(placement.banner).toBe(
      "Esta placa no pertenece a esta orden. Recarga la página e intenta de nuevo. Fuera de la lista.",
    );
    expect(placeEditErrors({ order_date: "Futura." }, 0).banner).toBeNull();
  });

  it("finds the first invalid field in screen order", () => {
    expect(
      firstInvalidField({ lines: [undefined, { city: { type: "x" } }], order_number: { type: "x" } }, 2),
    ).toBe("order_number");
    expect(firstInvalidField({ lines: [undefined, { city: { type: "x" } }] }, 2)).toBe("lines.1.city");
    expect(firstInvalidField({}, 2)).toBeNull();
    expect(editFieldId("f", "lines.1.city")).toBe("f-lines-1-city");
  });
});

describe("the delete confirmation", () => {
  it("counts the plates with real plurals", () => {
    expect(deleteDescription("4127", 3)).toBe("Se eliminará el pedido 4127 con sus 3 placas.");
    expect(deleteDescription("4127", 1)).toBe("Se eliminará el pedido 4127 con su placa.");
    expect(deleteDescription("4127", 0)).toBe("Se eliminará el pedido 4127. No tiene placas.");
  });
});
