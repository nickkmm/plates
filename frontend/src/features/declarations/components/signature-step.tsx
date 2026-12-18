import { LegalText } from "@/features/declarations/components/legal-text";
import { SignatureField } from "@/features/declarations/components/signature-field";
import { StepHeading } from "@/features/declarations/components/step-heading";
import { TermsConsent } from "@/features/declarations/components/terms-consent";

export function SignatureStep() {
  return (
    <>
      <StepHeading>Firma</StepHeading>
      <LegalText />
      <div className="flex flex-col gap-5 border-t pt-4">
        <TermsConsent />
        <SignatureField />
      </div>
    </>
  );
}
