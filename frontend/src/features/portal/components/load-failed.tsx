import { Button } from "@/components/ui/button";

export function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-4">
      <p className="text-sm">{message}</p>
      <Button type="button" variant="primary" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
