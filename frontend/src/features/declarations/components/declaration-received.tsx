import { StepHeading } from "@/features/declarations/components/step-heading";

// Takes the place of the sent form. The same for every declaration: it never
// shows a number, a status or an alert. The address, the e-mail and the
// fingerprint note are in the DeclarationFrame around it.
export function DeclarationReceived() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 leading-normal">
      <StepHeading>Recibimos tu declaración</StepHeading>
      <p>Un funcionario de INGSE la revisará y te contactará si hace falta algo.</p>
      <p>
        Si declaraste una pérdida, en el mostrador te entregaremos el documento para que lo autentiques en una notaría.
      </p>
      <p>Ya puedes cerrar esta página.</p>
    </div>
  );
}
