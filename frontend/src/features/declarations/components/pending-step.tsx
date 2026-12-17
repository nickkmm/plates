import { StepHeading } from "@/features/declarations/components/step-heading";

// Stands for the steps that are not built yet. It never looks like a success.
export function PendingStep() {
  return (
    <div className="flex flex-col gap-2">
      <StepHeading>Tu declaración no se ha enviado</StepHeading>
      <p className="leading-normal">Las fotos, la firma y el envío todavía no están disponibles en esta página.</p>
    </div>
  );
}
