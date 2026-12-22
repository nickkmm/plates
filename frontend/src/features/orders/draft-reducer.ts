import { applyTypeRules } from "@/features/orders/customer-rules";
import {
  createDraft,
  createLine,
  type CustomerField,
  type DraftCustomer,
  type DraftHeader,
  type DraftLine,
  type DraftParent,
  EMPTY_CUSTOMER_FIELDS,
  type LineType,
  type OrderDraft,
} from "@/features/orders/draft-schema";
import { suggestCity, withLineType, withPlateType } from "@/features/orders/line-rules";
import type { PlateType } from "@/lib/plate-values";
import { type DraftErrors, lineKey } from "@/features/orders/validate-draft";

export type PlainLineField = "plate_number" | "plate_to" | "quantity" | "reason" | "vehicle_brand";

export type DraftAction =
  | { type: "setHeader"; field: keyof DraftHeader; value: string }
  | { type: "selectCustomer"; id: number; name: string }
  | { type: "createCustomer"; name: string }
  | { type: "renameCustomer"; name: string }
  | { type: "setCustomerParent"; parent: DraftParent | null }
  | { type: "setCustomerField"; field: CustomerField; value: string }
  | { type: "addLine" }
  | { type: "removeLine"; id: number }
  | { type: "setLineField"; id: number; field: PlainLineField; value: string }
  | { type: "setLineType"; id: number; lineType: LineType }
  | { type: "setPlateType"; id: number; plateType: PlateType; hasTariff: boolean }
  | { type: "setCity"; id: number; city: string }
  | { type: "leaveCity"; id: number }
  | { type: "setPrice"; id: number; price: number | null }
  | { type: "setErrors"; errors: DraftErrors }
  | { type: "setError"; key: string; message: string | undefined }
  | { type: "load"; draft: OrderDraft; notices: DraftErrors }
  | { type: "unlinkDeclaration" }
  | { type: "reset" };

/** `notices` are the warnings of a loaded draft, by the same keys as `errors`; they block nothing. */
export type DraftState = { draft: OrderDraft; errors: DraftErrors; notices: DraftErrors };

export function initialState(draft: OrderDraft | null): DraftState {
  return { draft: draft ?? createDraft(), errors: {}, notices: {} };
}

// Drops the messages of what changed; the same object when there were none.
function without(errors: DraftErrors, gone: (key: string) => boolean): DraftErrors {
  const kept = Object.entries(errors).filter(([key]) => !gone(key));
  return kept.length === Object.keys(errors).length ? errors : Object.fromEntries(kept);
}

// The draft after a change, without the messages and notices of what changed.
function change(state: DraftState, draft: OrderDraft, gone: (key: string) => boolean): DraftState {
  return { draft, errors: without(state.errors, gone), notices: without(state.notices, gone) };
}

// Without a `field`, the change clears every message of the line.
function changeLine(state: DraftState, id: number, update: (line: DraftLine) => DraftLine, field?: string): DraftState {
  const lines = state.draft.lines.map((line) => (line.id === id ? update(line) : line));
  return change(state, { ...state.draft, lines }, (key) =>
    field ? key === lineKey(id, field) : key.startsWith(lineKey(id, "")),
  );
}

function changeCustomer(state: DraftState, customer: DraftCustomer, gone: (key: string) => boolean): DraftState {
  return change(state, { ...state.draft, customer }, gone);
}

const PARENT_KEYS = new Set(["customer.parent_customer_id", "customer.document_type", "customer.document_number"]);
const isCustomerKey = (key: string) => key === "requested_by" || key.startsWith("customer.");

function addLine(state: DraftState): DraftState {
  const { draft } = state;
  const lines = [...draft.lines, createLine(draft.next_line_id)];
  return { ...state, draft: { ...draft, lines, next_line_id: draft.next_line_id + 1 } };
}

// Removing the last line leaves one blank line.
function removeLine(state: DraftState, id: number): DraftState {
  const lines = state.draft.lines.filter((line) => line.id !== id);
  const next = change(state, { ...state.draft, lines }, (key) => key.startsWith(lineKey(id, "")));
  return lines.length > 0 ? next : addLine(next);
}

// The one owner of the order being typed and of its messages: changing a
// field clears its message.
export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  const { draft } = state;
  switch (action.type) {
    case "setHeader":
      return change(state, { ...draft, header: { ...draft.header, [action.field]: action.value } }, (key) => key === action.field);
    case "selectCustomer": {
      const same = draft.customer.kind === "existing" && draft.customer.id === action.id;
      const fields = same ? draft.customer.fields : EMPTY_CUSTOMER_FIELDS;
      return changeCustomer(state, { kind: "existing", id: action.id, name: action.name, fields }, isCustomerKey);
    }
    case "createCustomer":
      return changeCustomer(state, { kind: "new", name: action.name, parent: null, fields: EMPTY_CUSTOMER_FIELDS }, isCustomerKey);
    case "renameCustomer":
      if (draft.customer.kind !== "new") return state;
      return changeCustomer(state, { ...draft.customer, name: action.name }, (key) => key === "requested_by");
    case "setCustomerParent":
      if (draft.customer.kind !== "new") return state;
      return changeCustomer(state, { ...draft.customer, parent: action.parent }, (key) => PARENT_KEYS.has(key));
    case "setCustomerField": {
      const typed = { ...draft.customer.fields, [action.field]: action.value };
      const fields = action.field === "type" ? applyTypeRules(typed) : typed;
      return changeCustomer(state, { ...draft.customer, fields }, (key) => key === `customer.${action.field}`);
    }
    case "addLine":
      return addLine(state);
    case "removeLine":
      return removeLine(state, action.id);
    case "setLineField":
      return changeLine(state, action.id, (line) => ({ ...line, [action.field]: action.value }), action.field);
    case "setLineType":
      return changeLine(state, action.id, (line) => withLineType(line, action.lineType));
    case "setPlateType":
      return changeLine(state, action.id, (line) => withPlateType(line, action.plateType, action.hasTariff));
    case "setCity":
      return changeLine(state, action.id, (line) => ({ ...line, city: action.city, city_suggested: false }), "city");
    case "leaveCity":
      return changeLine(state, action.id, suggestCity, "city");
    case "setPrice":
      return changeLine(state, action.id, (line) => ({ ...line, unit_price: action.price, price_edited: true }), "unit_price");
    case "setErrors":
      return { ...state, errors: action.errors };
    case "setError": {
      const errors = without(state.errors, (key) => key === action.key);
      return { ...state, errors: action.message ? { ...errors, [action.key]: action.message } : errors };
    }
    case "load":
      return { draft: action.draft, errors: {}, notices: action.notices };
    case "unlinkDeclaration":
      return { ...state, draft: { ...draft, source: { kind: "none" } } };
    case "reset":
      return initialState(null);
  }
}
