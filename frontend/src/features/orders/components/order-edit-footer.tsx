import { Button } from "@/components/ui/button";

type OrderEditFooterProps = {
  /** The edit form's id: the save button sits outside it, in the panel's footer. */
  formId: string;
  onCancel: () => void;
  saving?: boolean;
};

// The order panel's footer in edit mode.
export function OrderEditFooter({ formId, onCancel, saving = false }: OrderEditFooterProps) {
  return (
    <div className="flex w-full flex-wrap justify-end gap-2">
      <Button variant="ghost" onClick={onCancel} disabled={saving}>
        Cancelar
      </Button>
      <Button type="submit" form={formId} variant="primary" loading={saving}>
        {saving ? "Guardando..." : "Guardar cambios"}
      </Button>
    </div>
  );
}
