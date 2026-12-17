"use client";

import { DataStep } from "@/features/declarations/components/data-step";
import { PendingStep } from "@/features/declarations/components/pending-step";
import { SavedDataNotice } from "@/features/declarations/components/saved-data-notice";
import { StepIndicator } from "@/features/declarations/components/step-indicator";
import { StepNavigation } from "@/features/declarations/components/step-navigation";
import { VehiclesStep } from "@/features/declarations/components/vehicles-step";
import { useDeclarationForm, useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";
import type { DeclarationFormOptions } from "@/features/declarations/schemas";

// The scroll margins keep a focused control, and the error under it, clear of
// the navigation that stays at the bottom.
const CLEAR_OF_NAVIGATION = "[&_:is(input,button,a)]:scroll-mt-12 [&_:is(input,button,a)]:scroll-mb-36";

export function DeclarationWizard({ options }: { options: DeclarationFormOptions }) {
  const { eraseAll } = useDeclarationForm();
  const { step, erasures, next, back } = useDeclarationProgress();
  const built = step === "data" || step === "vehicles";

  return (
    <>
      <StepIndicator step={step} />
      <form
        key={erasures}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void next();
        }}
        className={`flex flex-col gap-6 ${CLEAR_OF_NAVIGATION}`}
      >
        {step === "data" && <DataStep options={options} />}
        {step === "vehicles" && <VehiclesStep rules={options} />}
        {!built && <PendingStep />}
        <SavedDataNotice onErase={eraseAll} />
        <StepNavigation onBack={step === "data" ? undefined : back} hasNext={built} />
      </form>
    </>
  );
}
