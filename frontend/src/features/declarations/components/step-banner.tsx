"use client";

import { useEffect, useRef } from "react";
import { FormBanner } from "@/components/form-banner";
import { useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";

// The problem of this step that no field owns. The button that found it is at
// the bottom of the screen, so the focus comes up here.
export function StepBanner() {
  const { step, banners } = useDeclarationProgress();
  const ref = useRef<HTMLDivElement>(null);
  const message = banners[step];

  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message, banners]);

  if (!message) return null;
  return (
    <div ref={ref} tabIndex={-1} className="scroll-mt-4 outline-none">
      <FormBanner message={message} />
    </div>
  );
}
