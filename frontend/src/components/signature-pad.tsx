"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { paintStrokes, type Point, type Stroke } from "@/components/signature-strokes";
import { cn } from "@/lib/utils";

// The stored image's colors, not UI colors: the PNG is the same in both
// themes. The ink is the --plate-ink value.
const EXPORT_BACKGROUND = "#ffffff";
const EXPORT_INK = "#141414";

export type SignaturePadHandle = {
  toPng(): Promise<Blob>;
  clear(): void;
  isEmpty(): boolean;
};

type SignaturePadProps = {
  label: string;
  clearLabel: string;
  /** The text alternative: the box is for a handwritten signature. */
  description: string;
  onChange?: (isEmpty: boolean) => void;
  disabled?: boolean;
  ref?: Ref<SignaturePadHandle>;
  id?: string;
  className?: string;
};

function pointOf(event: PointerEvent<HTMLCanvasElement>): Point {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

// A signature drawn with a finger, a stylus or the mouse. The strokes are
// kept as points, so a resize or a theme change repaints them, and toPng()
// draws them again in dark ink on white.
export function SignaturePad({ label, clearLabel, description, onChange, disabled = false, ref, id, className }: SignaturePadProps) {
  const autoId = useId();
  const padId = id ?? autoId;
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const emptyNow = useRef(true);
  const [empty, setEmpty] = useState(true);

  // The backing store is the CSS size times devicePixelRatio; the on-screen
  // ink is the canvas's text-foreground color.
  const repaint = useCallback(() => {
    const element = canvas.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const context = element.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintStrokes(context, strokes.current, width, height, getComputedStyle(element).color);
  }, []);

  useEffect(() => {
    repaint();
    const themeObserver = new MutationObserver(repaint);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(repaint);
    if (canvas.current) resizeObserver?.observe(canvas.current);
    return () => {
      themeObserver.disconnect();
      resizeObserver?.disconnect();
    };
  }, [repaint]);

  const update = () => {
    const next = strokes.current.length === 0;
    if (next === emptyNow.current) return;
    emptyNow.current = next;
    setEmpty(next);
    onChange?.(next);
  };

  const clear = () => {
    strokes.current = [];
    current.current = null;
    repaint();
    update();
  };

  useImperativeHandle(ref, () => ({
    clear,
    isEmpty: () => emptyNow.current,
    toPng: () =>
      new Promise<Blob>((resolve, reject) => {
        const { width, height } = canvas.current?.getBoundingClientRect() ?? { width: 0, height: 0 };
        const ratio = window.devicePixelRatio || 1;
        const output = document.createElement("canvas");
        output.width = Math.round(width * ratio);
        output.height = Math.round(height * ratio);
        const context = output.getContext("2d");
        if (!context) return reject(new Error("The canvas has no 2D context."));
        context.scale(ratio, ratio);
        context.fillStyle = EXPORT_BACKGROUND;
        context.fillRect(0, 0, width, height);
        paintStrokes(context, strokes.current, width, height, EXPORT_INK);
        output.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The signature could not be exported as a PNG."))), "image/png");
      }),
  }));

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !event.isPrimary) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is no longer active can't be captured; the stroke still draws.
    }
    const { width, height } = event.currentTarget.getBoundingClientRect();
    current.current = { points: [pointOf(event)], width, height };
    strokes.current.push(current.current);
    repaint();
    update();
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !current.current || !event.isPrimary) return;
    current.current.points.push(pointOf(event));
    repaint();
  };

  const onPointerEnd = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.isPrimary) current.current = null;
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <span id={`${padId}-label`} className="text-sm font-medium text-foreground">
        {label}
      </span>
      <div
        data-disabled={disabled}
        className="relative h-52 w-full overflow-hidden rounded-lg border border-input bg-card data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 bottom-12 border-b border-dashed border-border" />
        <canvas
          ref={canvas}
          id={padId}
          role="img"
          aria-labelledby={`${padId}-label`}
          aria-describedby={`${padId}-description`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className={cn("absolute inset-0 size-full touch-none text-foreground", disabled ? "cursor-not-allowed" : "cursor-crosshair")}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p id={`${padId}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
        <Button type="button" variant="ghost" disabled={disabled || empty} onClick={clear}>
          {clearLabel}
        </Button>
      </div>
    </div>
  );
}
