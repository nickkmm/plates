import { Button } from "@/components/ui/button";
import { platesLabel } from "@/features/portal/schemas";

type SubmitBarProps = { count: number; missing?: boolean; onSend: () => void };

export function SubmitBar({ count, missing = false, onSend }: SubmitBarProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 sm:static sm:mx-0 sm:border-t-0 sm:px-0">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{platesLabel(count)} en tu pedido</p>
        {missing && (
          <p role="alert" className="text-sm text-danger">
            Agrega al menos una placa para enviar tu pedido.
          </p>
        )}
      </div>
      <Button type="button" variant="primary" onClick={onSend}>
        Enviar a INGSE
      </Button>
    </div>
  );
}
