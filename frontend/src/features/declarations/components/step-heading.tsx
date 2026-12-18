"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";

// The title of a step. Arriving at the step scrolls to the top and focuses
// it, so a screen reader hears the change; the first load leaves the focus
// alone, and so does an arrival that focuses a field with an error.
export function StepHeading({ children }: { children: ReactNode }) {
  const { visit, focusTarget } = useDeclarationProgress();
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (visit === 0 || focusTarget) return;
    window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [visit, focusTarget]);

  return (
    <h2 ref={ref} tabIndex={-1} className="text-xl leading-tight outline-none">
      {children}
    </h2>
  );
}
