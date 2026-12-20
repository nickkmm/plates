import { Button } from "@/components/ui/button";
import { platesLabel } from "@/features/portal/schemas";

export function SubmitBar({ count, onSend }: { count: number; onSend: () => void }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 sm:static sm:mx-0 sm:border-t-0 sm:px-0">
      <p className="text-sm font-medium">{platesLabel(count)} en tu pedido</p>
      <Button type="button" variant="primary" disabled={count === 0} onClick={onSend}>
        Enviar a INGSE
      </Button>
    </div>
  );
}
