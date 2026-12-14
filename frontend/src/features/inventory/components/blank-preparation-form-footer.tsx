import { Button } from "@/components/ui/button";

// The side panel's footer for BlankPreparationForm: its submit button sits
// outside the form and points at it.
export function BlankPreparationFormFooter({
  formId,
  onCancel,
  pending = false,
}: {
  formId: string;
  onCancel: () => void;
  pending?: boolean;
}) {
  return (
    <>
      <Button variant="ghost" onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" form={formId} variant="primary" loading={pending}>
        Registrar alistamiento
      </Button>
    </>
  );
}
