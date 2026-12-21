"use client";

import { createContext, type Dispatch, type ReactNode, useContext, useReducer } from "react";
import {
  changeField,
  emptyDraft,
  type FieldErrors,
  LINE_FIELDS,
  type LineDraft,
  type LineField,
  sameDraft,
} from "@/features/portal/schemas";

export type SaveStatus = "idle" | "saving" | "saved";

export type LineFormState = {
  draft: LineDraft;
  touched: Partial<Record<LineField, boolean>>;
  serverErrors: FieldErrors;
  submitted: boolean;
};

export type EditingState = LineFormState & { lineId: number; stored: LineDraft };

export type PortalPedidoState = {
  newLine: LineFormState;
  editing: EditingState | null;
  save: SaveStatus;
};

export type PortalPedidoAction =
  | { type: "new/change"; field: LineField; value: string }
  | { type: "new/blur"; field: LineField }
  | { type: "new/submit" }
  | { type: "new/serverErrors"; errors: FieldErrors }
  | { type: "new/added" }
  | { type: "edit/start"; lineId: number; draft: LineDraft }
  | { type: "edit/change"; field: LineField; value: string }
  | { type: "edit/blur"; field: LineField }
  | { type: "edit/saved"; lineId: number; draft: LineDraft }
  | { type: "edit/refused"; lineId: number; draft: LineDraft; errors: FieldErrors }
  | { type: "edit/stop"; lineId: number }
  | { type: "save/status"; status: SaveStatus };

function freshForm(draft: LineDraft): LineFormState {
  return { draft, touched: {}, serverErrors: {}, submitted: false };
}

function changed<T extends LineFormState>(form: T, field: LineField, value: string): T {
  const serverErrors = { ...form.serverErrors };
  delete serverErrors[field];
  return { ...form, draft: changeField(form.draft, field, value), serverErrors };
}

function blurred<T extends LineFormState>(form: T, field: LineField): T {
  return { ...form, touched: { ...form.touched, [field]: true } };
}

function edited(editing: EditingState, field: LineField, value: string): EditingState {
  const next = changed(editing, field, value);
  return sameDraft(next.draft, next.stored) ? { ...next, serverErrors: {} } : next;
}

function refused(editing: EditingState, sent: LineDraft, errors: FieldErrors): EditingState {
  if (sameDraft(editing.draft, editing.stored)) return { ...editing, serverErrors: {} };
  const serverErrors: FieldErrors = {};
  for (const field of LINE_FIELDS) {
    if (errors[field] && editing.draft[field] === sent[field]) serverErrors[field] = errors[field];
  }
  return { ...editing, serverErrors };
}

export const initialPortalPedidoState: PortalPedidoState = {
  newLine: freshForm(emptyDraft()),
  editing: null,
  save: "idle",
};

export function portalPedidoReducer(state: PortalPedidoState, action: PortalPedidoAction): PortalPedidoState {
  switch (action.type) {
    case "new/change":
      return { ...state, newLine: changed(state.newLine, action.field, action.value) };
    case "new/blur":
      return { ...state, newLine: blurred(state.newLine, action.field) };
    case "new/submit":
      return { ...state, newLine: { ...state.newLine, submitted: true } };
    case "new/serverErrors":
      return { ...state, newLine: { ...state.newLine, serverErrors: action.errors } };
    case "new/added":
      return { ...state, newLine: freshForm(emptyDraft(state.newLine.draft)) };
    case "edit/start":
      return { ...state, editing: { ...freshForm(action.draft), lineId: action.lineId, stored: action.draft } };
    case "edit/change":
      return state.editing
        ? {
            ...state,
            editing: edited(state.editing, action.field, action.value),
            save: state.save === "saved" ? "idle" : state.save,
          }
        : state;
    case "edit/blur":
      return state.editing ? { ...state, editing: blurred(state.editing, action.field) } : state;
    case "edit/saved":
      return state.editing?.lineId === action.lineId
        ? { ...state, editing: { ...state.editing, stored: action.draft, serverErrors: {} } }
        : state;
    case "edit/refused":
      return state.editing?.lineId === action.lineId
        ? { ...state, editing: refused(state.editing, action.draft, action.errors) }
        : state;
    case "edit/stop":
      return state.editing?.lineId === action.lineId ? { ...state, editing: null } : state;
    case "save/status":
      return { ...state, save: action.status };
  }
}

const StateContext = createContext<PortalPedidoState | null>(null);
const DispatchContext = createContext<Dispatch<PortalPedidoAction> | null>(null);

export function PortalPedidoProvider({
  children,
  initialState = initialPortalPedidoState,
}: {
  children: ReactNode;
  initialState?: PortalPedidoState;
}) {
  const [state, dispatch] = useReducer(portalPedidoReducer, initialState);
  return (
    <DispatchContext.Provider value={dispatch}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
    </DispatchContext.Provider>
  );
}

export function usePortalPedidoState(): PortalPedidoState {
  const state = useContext(StateContext);
  if (!state) throw new Error("usePortalPedidoState must be used inside PortalPedidoProvider");
  return state;
}

export function usePortalPedidoDispatch(): Dispatch<PortalPedidoAction> {
  const dispatch = useContext(DispatchContext);
  if (!dispatch) throw new Error("usePortalPedidoDispatch must be used inside PortalPedidoProvider");
  return dispatch;
}

export function shownErrors(form: LineFormState, client: FieldErrors): FieldErrors {
  const shown: FieldErrors = { ...form.serverErrors };
  for (const [field, message] of Object.entries(client) as [LineField, string][]) {
    if (!shown[field] && (form.submitted || form.touched[field])) shown[field] = message;
  }
  return shown;
}
