import type {
  ProductionDeclaration,
  ProductionDeclarationCard,
  ProductionOrder,
  ProductionPlate,
  ProductionOrderSummary,
} from "@/features/production/schemas";
import { todayInBogota } from "@/lib/dates";

// Orders for the stories: dates are relative to today in Bogota, so the
// overdue and today badges stay true whenever Storybook runs.
export const TODAY = todayInBogota();

export function dayFromToday(days: number): string {
  const date = new Date(`${TODAY}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function storyOrder(id: number, extra: Partial<ProductionOrderSummary> = {}): ProductionOrderSummary {
  return {
    id,
    order_number: String(8000 + id),
    customer: "TRANSITOS SAS",
    plates: [{ plate_number: "ABC123", plate_type: "CARRO PARTICULAR" }],
    delivery_date: dayFromToday(3),
    has_declaration: false,
    status: "pending",
    status_changed_at: null,
    ...extra,
  };
}

export const MANY_PLATES = [
  { plate_number: "ABC123", plate_type: "CARRO PARTICULAR" },
  { plate_number: "XYZ98D", plate_type: "MOTO PARTICULAR" },
  { plate_number: "TAX123", plate_type: "CARRO PÚBLICO" },
  { plate_number: "R12345", plate_type: "REMOLQUE" },
  { plate_number: null, plate_type: "MOTO PARTICULAR" },
];

// The order panel's data. The photo URLs point at a tiny image so the
// thumbnails render without the API.
export function storyPlate(id: number, extra: Partial<ProductionPlate> = {}): ProductionPlate {
  return {
    id,
    plate_type: "CARRO PARTICULAR",
    plate_number: "ABC123",
    plate_to: null,
    quantity: 1,
    city: "CALI",
    reason: "DETERIORO",
    vehicle_brand: "MAZDA",
    is_voided: false,
    is_plate_annulled: false,
    is_batch_replacement: false,
    material: "CARRO PARTICULAR",
    ...extra,
  };
}

export function storyCard(id: number, extra: Partial<ProductionDeclarationCard> = {}): ProductionDeclarationCard {
  return {
    id,
    plate_number: "ABC123",
    vehicle_type: "CARRO PARTICULAR",
    reason: "DETERIORO",
    is_loss: false,
    plate_quantity: 2,
    transit_license: "10012345678",
    engine_number: "G4FC123456",
    chassis_number: "9BWZZZ377VT004251",
    registered_in: "CALI",
    vehicle_brand: "MAZDA",
    has_front: true,
    has_back: true,
    has_used_plates: true,
    ...extra,
  };
}

export function storyDeclaration(id: number, extra: Partial<ProductionDeclaration> = {}): ProductionDeclaration {
  return {
    id,
    status: "approved",
    declarant_name: "MARIA LOPEZ",
    declarant_document_type: "CÉDULA",
    declarant_document_number: "1020304050",
    declarant_phone: "3001112233",
    has_id_front: true,
    has_id_back: true,
    cards: [storyCard(1)],
    ...extra,
  };
}

export function storyDetail(extra: Partial<ProductionOrder> = {}): ProductionOrder {
  return {
    id: 7,
    order_number: "8001",
    order_date: dayFromToday(-2),
    customer: "TRANSITOS SAS",
    delivery_date: dayFromToday(1),
    client_order_number: "P-77",
    tracking_number: null,
    notes: "Entregar en la sede norte",
    received_by: "JUAN PEREZ",
    status: "in_progress",
    status_changed_at: null,
    plates: [storyPlate(1)],
    events: [
      { type: "advance", from_status: "pending", to_status: "in_progress", username: "ana", created_at: `${dayFromToday(-1)}T14:05:00Z` },
    ],
    declaration_ids: [],
    declarations: [],
    delivery: null,
    ...extra,
  };
}
