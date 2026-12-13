import { Button } from "@/components/ui/button";

// The side panel's footer for CustomerForm: its submit button sits outside
// the form and points at it.
export function CustomerFormFooter({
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
        Guardar cambios
      </Button>
    </>
  );
}
