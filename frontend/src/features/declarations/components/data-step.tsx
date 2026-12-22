import { DataPolicyConsent } from "@/features/declarations/components/data-policy-consent";
import { DataPolicyText } from "@/features/declarations/components/data-policy-text";
import { DeclarantFields } from "@/features/declarations/components/declarant-fields";
import { RadioField } from "@/features/declarations/components/radio-field";
import { StepHeading } from "@/features/declarations/components/step-heading";
import { ACTING_AS_CHOICES, type DeclarationFormOptions } from "@/features/declarations/schemas";

export function DataStep({ options }: { options: DeclarationFormOptions }) {
  const { marketing } = options;

  return (
    <>
      <div className="flex flex-col gap-2">
        <StepHeading>Datos</StepHeading>
        <p className="leading-normal text-muted-foreground">
          Declara a tu propio nombre: debes ser titular de todas las tarjetas de propiedad que agregues.
        </p>
      </div>
      <div className="flex flex-col gap-5">
        <RadioField name="acting_as" label="Calidad en la que actúas" options={ACTING_AS_CHOICES} />
        <DeclarantFields documentTypes={options.document_types} cities={options.cities} />
      </div>
      <div className="flex flex-col gap-5 border-t pt-6">
        <DataPolicyText policy={options.data_policy} />
        <DataPolicyConsent />
        <RadioField
          name="marketing_consent"
          label={marketing.statement}
          options={[
            { value: marketing.choice_yes, label: "SÍ" },
            { value: marketing.choice_no, label: "NO" },
          ]}
          inline
        />
      </div>
    </>
  );
}
