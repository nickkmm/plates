"use client";

import { ConfirmationStep } from "@/features/declarations/components/confirmation-step";
import { DataStep } from "@/features/declarations/components/data-step";
import { DeclarationReceived } from "@/features/declarations/components/declaration-received";
import { Honeypot } from "@/features/declarations/components/honeypot";
import { PhotosStep } from "@/features/declarations/components/photos-step";
import { SavedDataNotice } from "@/features/declarations/components/saved-data-notice";
import { SendProgress } from "@/features/declarations/components/send-progress";
import { SignatureStep } from "@/features/declarations/components/signature-step";
import { StepBanner } from "@/features/declarations/components/step-banner";
import { StepIndicator } from "@/features/declarations/components/step-indicator";
import { StepNavigation } from "@/features/declarations/components/step-navigation";
import { TurnstileWidget } from "@/features/declarations/components/turnstile-widget";
import { VehiclesStep } from "@/features/declarations/components/vehicles-step";
import { useDeclarationForm, useDeclarationProgress } from "@/features/declarations/context/declaration-form-context";
import { useSubmission, useUploadPercent } from "@/features/declarations/context/submission-context";
import type { DeclarationFormOptions } from "@/features/declarations/schemas";

// The scroll margins keep a focused control, and the error under it, clear of
// the navigation that stays at the bottom.
const CLEAR_OF_NAVIGATION = "[&_:is(input,button,a)]:scroll-mt-12 [&_:is(input,button,a)]:scroll-mb-36";

function UploadProgress() {
  return <SendProgress percent={useUploadPercent()} />;
}

export function DeclarationWizard({ options }: { options: DeclarationFormOptions }) {
  const { eraseAll } = useDeclarationForm();
  const { step, erasures, next, back } = useDeclarationProgress();
  const { status, attempts, unverified, setTurnstileResponse, submit } = useSubmission();
  const sending = status === "sending";
  const last = step === "confirmation";

  if (status === "received") return <DeclarationReceived />;
  return (
    <>
      <StepIndicator step={step} />
      <form
        key={erasures}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (last) void submit(String(new FormData(event.currentTarget).get("website") ?? ""));
          else void next();
        }}
        className={`flex flex-col gap-6 ${CLEAR_OF_NAVIGATION}`}
      >
        <Honeypot />
        <StepBanner />
        {step === "data" && <DataStep options={options} />}
        {step === "vehicles" && <VehiclesStep rules={options} />}
        {step === "photos" && <PhotosStep />}
        {step === "signature" && <SignatureStep />}
        {last && <ConfirmationStep marketing={options.marketing} sending={sending} />}
        {last && options.turnstile_site_key && (
          <TurnstileWidget
            siteKey={options.turnstile_site_key}
            attempts={attempts}
            missing={unverified}
            onResponse={setTurnstileResponse}
          />
        )}
        <SavedDataNotice onErase={eraseAll} disabled={sending} />
        <StepNavigation
          onBack={step === "data" ? undefined : back}
          submitLabel={last ? "Enviar declaración" : "Siguiente"}
          sending={sending}
        >
          {sending && <UploadProgress />}
        </StepNavigation>
      </form>
    </>
  );
}
