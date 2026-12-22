import { Button } from "@/components/ui/button";
import { platesLabel } from "@/features/portal/schemas";

type SubmitBarProps = { count: number; onSend: () => void };

export function SubmitBar({ count, onSend }: SubmitBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 sm:px-6 lg:sticky lg:rounded-b-lg lg:px-4">
      <p className="font-semibold tabular-nums">{platesLabel(count)}</p>
      <Button type="button" variant="primary" onClick={onSend}>
        Enviar a INGSE
      </Button>
    </div>
  );
}
