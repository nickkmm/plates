"use client";

import { useDeclarationFormOptions } from "@/features/declarations/api/use-declaration-form-options";
import { DeclarationFormSkeleton } from "@/features/declarations/components/declaration-form-skeleton";
import { DeclarationFrame } from "@/features/declarations/components/declaration-frame";
import { DeclarationWizard } from "@/features/declarations/components/declaration-wizard";
import { FormLoadError } from "@/features/declarations/components/form-load-error";
import { FormUnavailable } from "@/features/declarations/components/form-unavailable";
import { DeclarationFormProvider } from "@/features/declarations/context/declaration-form-context";
import { SubmissionProvider } from "@/features/declarations/context/submission-context";
import { NETWORK_MESSAGE } from "@/lib/api/errors";

// The options decide what to show, data first: once the form is on screen a
// later refetch, even a failed one, never takes it away.
function DeclarationContent() {
  const { data, error, isPaused, refetch } = useDeclarationFormOptions();

  if (data) {
    return (
      <DeclarationFormProvider rules={data}>
        <SubmissionProvider siteKey={data.turnstile_site_key}>
          <DeclarationWizard options={data} />
        </SubmissionProvider>
      </DeclarationFormProvider>
    );
  }
  if (error?.code === "unavailable") return <FormUnavailable message={error.message} />;
  // Offline, the request waits paused instead of failing.
  if (error || isPaused) return <FormLoadError message={error?.message ?? NETWORK_MESSAGE} onRetry={() => void refetch()} />;
  return <DeclarationFormSkeleton />;
}

export function DeclarationScreen() {
  return (
    <DeclarationFrame>
      <DeclarationContent />
    </DeclarationFrame>
  );
}
