"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";

// The title of a step. Arriving at the step scrolls to the top and focuses
// it, so a screen reader hears the change; the first load leaves the focus alone.
export function StepHeading({ children }: { children: ReactNode }) {
  const { visit } = useDeclarationProgress();
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (visit === 0) return;
    window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [visit]);

  return (
    <h2 ref={ref} tabIndex={-1} className="text-xl leading-tight outline-none">
      {children}
    </h2>
  );
}
