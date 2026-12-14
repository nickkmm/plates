import { describe, expect, it } from "vitest";
import { mayAdvance, mayUndo } from "@/features/production";
import { canMoveBack, canMoveForward, deliveryTone, nextStatus, previousStatus } from "@/features/production/steps";

const MANAGE = new Set(["production.view", "production.manage"]);
const DELIVER = new Set(["production.view", "production.deliver"]);
const VIEW = new Set(["production.view"]);
const STATUSES = ["pending", "in_progress", "ready", "delivered"];

// The same tables as may_advance / may_undo in app/production/service.py.
describe("mayAdvance and mayUndo", () => {
  it.each([
    ["production.manage", MANAGE, [true, true, true, true], [true, true, true, true]],
    ["production.deliver", DELIVER, [false, false, true, false], [false, false, false, true]],
    ["production.view", VIEW, [false, false, false, false], [false, false, false, false]],
  ])("%s", (_name, permissions, advance, undo) => {
    expect(STATUSES.map((status) => mayAdvance(status, permissions))).toEqual(advance);
    expect(STATUSES.map((status) => mayUndo(status, permissions))).toEqual(undo);
  });
});

describe("steps", () => {
  it("moves one status at a time and stops at both ends", () => {
    expect(STATUSES.map(nextStatus)).toEqual(["in_progress", "ready", "delivered", null]);
    expect(STATUSES.map(previousStatus)).toEqual([null, "pending", "in_progress", "ready"]);
    expect(nextStatus("bogus")).toBeNull();
  });

  it("offers only the steps there are and the user may make", () => {
    expect(STATUSES.map((status) => canMoveForward(status, MANAGE))).toEqual([true, true, true, false]);
    expect(STATUSES.map((status) => canMoveBack(status, MANAGE))).toEqual([false, true, true, true]);
    expect(STATUSES.map((status) => canMoveForward(status, DELIVER))).toEqual([false, false, true, false]);
    expect(STATUSES.map((status) => canMoveBack(status, DELIVER))).toEqual([false, false, false, true]);
  });

  it("colors the delivery date: overdue, today, later", () => {
    expect(deliveryTone("2026-12-13", "2026-12-14")).toBe("danger");
    expect(deliveryTone("2026-12-14", "2026-12-14")).toBe("warning");
    expect(deliveryTone("2026-12-15", "2026-12-14")).toBe("neutral");
  });
});
