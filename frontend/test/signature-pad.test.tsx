import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { SignaturePad, type SignaturePadHandle } from "@/components/signature-pad";

// jsdom has no 2D canvas and no ResizeObserver: a fake context records the
// fill color at each fillRect, and toBlob hands back a PNG blob.
let fills: string[];
let contexts: { strokeStyle: string; arc: Mock; lineTo: Mock }[];

function fakeContext() {
  const context = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    setTransform: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(() => fills.push(context.fillStyle)),
  };
  contexts.push(context);
  return context;
}

beforeEach(() => {
  fills = [];
  contexts = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => fakeContext() as unknown as CanvasRenderingContext2D,
  );
  HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
    callback(new Blob(["png"], { type: "image/png" }));
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup(disabled = false) {
  const ref = createRef<SignaturePadHandle>();
  const onChange = vi.fn();
  const pad = (locked: boolean) => (
    <SignaturePad
      ref={ref}
      label="Firma de quien recibe"
      clearLabel="Borrar firma"
      description="Firma a mano en el recuadro."
      onChange={onChange}
      disabled={locked}
    />
  );
  const { rerender } = render(pad(disabled));
  return {
    ref,
    onChange,
    lock: () => rerender(pad(true)),
    pad: screen.getByRole("img", { name: "Firma de quien recibe" }),
    clearButton: screen.getByRole("button", { name: "Borrar firma" }),
  };
}

function stroke(pad: HTMLElement) {
  const pointer = { isPrimary: true, pointerId: 1 };
  fireEvent.pointerDown(pad, { ...pointer, clientX: 10, clientY: 20 });
  fireEvent.pointerMove(pad, { ...pointer, clientX: 30, clientY: 40 });
  fireEvent.pointerMove(pad, { ...pointer, clientX: 50, clientY: 30 });
  fireEvent.pointerUp(pad, { ...pointer, clientX: 50, clientY: 30 });
}

describe("SignaturePad", () => {
  it("starts empty", () => {
    const { ref, onChange, pad, clearButton } = setup();

    expect(ref.current!.isEmpty()).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(pad).toHaveAccessibleDescription("Firma a mano en el recuadro.");
    expect(clearButton).toBeDisabled();
  });

  it("is not empty after a stroke and reports it once", () => {
    const { ref, onChange, pad, clearButton } = setup();

    stroke(pad);
    stroke(pad);

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(false);
    expect(ref.current!.isEmpty()).toBe(false);
    expect(clearButton).toBeEnabled();
  });

  it("is empty again after the clear button or clear()", () => {
    const { ref, onChange, pad, clearButton } = setup();

    stroke(pad);
    fireEvent.click(clearButton);
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(ref.current!.isEmpty()).toBe(true);

    stroke(pad);
    ref.current!.clear();
    ref.current!.clear();
    expect(onChange.mock.calls).toEqual([[false], [true], [false], [true]]);
    expect(ref.current!.isEmpty()).toBe(true);
  });

  it("exports a PNG drawn on a white fill", async () => {
    const { ref, pad } = setup();
    stroke(pad);

    const blob = await ref.current!.toPng();

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("image/png");
    expect(fills).toEqual(["#ffffff"]);
    expect(contexts.at(-1)!.strokeStyle).toBe("#141414");
  });

  it("rejects when the canvas yields no blob", async () => {
    const { ref } = setup();
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) {
      callback(null);
    };

    await expect(ref.current!.toPng()).rejects.toThrow(Error);
  });

  it("draws nothing and disables the clear button when disabled", () => {
    const { ref, onChange, pad, clearButton } = setup(true);

    stroke(pad);

    expect(ref.current!.isEmpty()).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(clearButton).toBeDisabled();
  });

  it("stops a stroke in progress when it becomes disabled", async () => {
    const { ref, pad, lock } = setup();
    const pointer = { isPrimary: true, pointerId: 1 };

    fireEvent.pointerDown(pad, { ...pointer, clientX: 10, clientY: 20 });
    lock();
    fireEvent.pointerMove(pad, { ...pointer, clientX: 30, clientY: 40 });
    fireEvent.pointerUp(pad, { ...pointer, clientX: 30, clientY: 40 });
    await ref.current!.toPng();

    // Only the first point was kept: the export paints a dot, no line.
    const exported = contexts.at(-1)!;
    expect(exported.arc).toHaveBeenCalledTimes(1);
    expect(exported.lineTo).not.toHaveBeenCalled();
  });
});
