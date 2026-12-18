import type { CollidingPlate, DuplicatePlate } from "@/features/duplicates/schemas";

export function storyPlate(id: number, extra: Partial<CollidingPlate> = {}): CollidingPlate {
  return {
    id,
    plate_type: "CARRO PARTICULAR",
    plate_number: "HMF922",
    plate_to: null,
    quantity: 2,
    city: "PALMIRA",
    reason: "DETERIORO",
    vehicle_brand: "MAZDA",
    is_voided: false,
    is_plate_annulled: false,
    is_batch_replacement: false,
    is_possible_duplicate: true,
    order: { id: 100 + id, order_number: String(6900 + id), order_date: "2026-12-04", customer: "TRANSITOS SAS", production_status: "pending" },
    ...extra,
  };
}

/** A match that differs in its quantity, city, order and date. */
export const MATCH = storyPlate(2, {
  quantity: 1,
  city: null,
  is_possible_duplicate: false,
  order: { id: 102, order_number: "6710", order_date: "2026-11-18", customer: "TRANSITOS SAS", production_status: "delivered" },
});

export const LONG_CUSTOMER = "ASOCIACION DE TRANSPORTADORES Y CONDUCTORES DEL VALLE DEL CAUCA LTDA";

export function storyDuplicate(id: number, extra: Partial<DuplicatePlate> = {}): DuplicatePlate {
  return { ...storyPlate(id), collisions: [MATCH], ...extra };
}
