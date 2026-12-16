import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderDraftProvider, useDraftActions, useOrderDraft } from "@/features/orders/context/order-draft-context";
import { type DraftAction, draftReducer, initialState } from "@/features/orders/draft-reducer";
import { createDraft, type OrderDraft } from "@/features/orders/draft-schema";
import { DRAFT_VERSION, loadDraft, saveDraft } from "@/features/orders/draft-storage";
import { clearStoredOrderDraft, ORDER_DRAFT_STORAGE_KEY } from "@/lib/order-draft-storage";

const stored = () => window.localStorage.getItem(ORDER_DRAFT_STORAGE_KEY);
const reduce = (...actions: DraftAction[]) => actions.reduce(draftReducer, initialState(null));

function typed(order_number = "598"): OrderDraft {
  const draft = createDraft();
  return { ...draft, header: { ...draft.header, order_number } };
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("draft reducer", () => {
  it("adds lines with new ids and leaves a blank one when the last is removed", () => {
    const two = reduce({ type: "addLine" });
    expect(two.draft.lines.map((line) => line.id)).toEqual([1, 2]);
    const none = [1, 2].reduce((state, id) => draftReducer(state, { type: "removeLine", id }), two);
    expect(none.draft.lines).toMatchObject([{ id: 3, line_type: "placa", plate_number: "" }]);
  });

  it("clears only the message of the field that changes", () => {
    const errors = { order_number: "a", "lines.1.city": "b", "lines.1.quantity": "c", "lines.11.city": "d" };
    const failed = reduce({ type: "setErrors", errors });
    expect(draftReducer(failed, { type: "setCity", id: 1, city: "CALI" }).errors).toEqual({
      order_number: "a", "lines.1.quantity": "c", "lines.11.city": "d",
    });
    expect(draftReducer(failed, { type: "setLineType", id: 1, lineType: "muestra" }).errors).toEqual({
      order_number: "a", "lines.11.city": "d",
    });
  });

  it("forgets what was typed for another customer, and clears the fields a type excludes", () => {
    const state = reduce(
      { type: "createCustomer", name: "ANA" },
      { type: "setCustomerField", field: "address", value: "CALLE 1" },
      { type: "setCustomerField", field: "type", value: "EMPRESA" },
    );
    expect(state.draft.customer.fields.address).toBe("");
    const other = draftReducer(
      draftReducer(state, { type: "setCustomerField", field: "phone", value: "300" }),
      { type: "selectCustomer", id: 12, name: "MARIA" },
    );
    expect(other.draft.customer).toMatchObject({ kind: "existing", id: 12, fields: { phone: "" } });
  });

  it("puts COLOMBIA back when a nationwide line is left without a city", () => {
    const state = reduce({ type: "setCity", id: 1, city: "" }, { type: "leaveCity", id: 1 });
    expect(state.draft.lines[0].city).toBe("COLOMBIA");
  });
});

describe("draft storage", () => {
  it("gives a user back their draft, and keeps nothing for a blank one", () => {
    saveDraft(1, typed());
    expect(loadDraft(1)?.header.order_number).toBe("598");
    saveDraft(1, createDraft());
    expect(stored()).toBeNull();
  });

  it.each([
    ["corrupt", "{not json"],
    ["of another shape", JSON.stringify({ version: DRAFT_VERSION, user_id: 1, draft: { lines: [] } })],
    ["of another version", JSON.stringify({ version: DRAFT_VERSION + 1, user_id: 1, draft: createDraft() })],
    ["of another user", JSON.stringify({ version: DRAFT_VERSION, user_id: 2, draft: createDraft() })],
  ])("removes a draft %s", (_label, text) => {
    window.localStorage.setItem(ORDER_DRAFT_STORAGE_KEY, text);
    expect(loadDraft(1)).toBeNull();
    expect(stored()).toBeNull();
  });

  it("never throws when storage is blocked", () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(loadDraft(1)).toBeNull();
    expect(() => saveDraft(1, typed())).not.toThrow();
    expect(() => clearStoredOrderDraft()).not.toThrow();
  });
});

describe("OrderDraftProvider", () => {
  function setup() {
    vi.useFakeTimers();
    const wrapper = ({ children }: { children: ReactNode }) => <OrderDraftProvider userId={1}>{children}</OrderDraftProvider>;
    const hook = renderHook(() => ({ draft: useOrderDraft(), ...useDraftActions() }), { wrapper });
    const type = (value: string) =>
      act(() => hook.result.current.dispatch({ type: "setHeader", field: "order_number", value }));
    return { ...hook, type };
  }

  it("throws when useOrderDraft is used outside it", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useOrderDraft())).toThrow("useOrderDraft must be used inside OrderDraftProvider");
  });

  it("restores the draft and saves it a moment after typing", () => {
    saveDraft(1, typed("1"));
    const { result, type } = setup();
    expect(result.current.draft.header.order_number).toBe("1");
    type("12");
    expect(stored()).not.toContain('"12"');
    act(() => void vi.advanceTimersByTime(400));
    expect(stored()).toContain('"12"');
  });

  it("saves at once when the page is left", () => {
    const { type, unmount } = setup();
    type("12");
    act(() => void window.dispatchEvent(new Event("pagehide")));
    expect(stored()).toContain('"12"');
    type("123");
    unmount();
    expect(stored()).toContain('"123"');
  });

  it("a pending write never brings a removed draft back", () => {
    const { type, unmount } = setup();
    type("12");
    act(() => clearStoredOrderDraft());
    act(() => void vi.advanceTimersByTime(1000));
    unmount();
    expect(stored()).toBeNull();
  });
});
