import { Button } from "@/components/ui/button";

// What a block shows instead of its content when it can't be loaded or drawn.
export function BlockError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 py-2">
      <p className="text-sm text-muted-foreground">No pudimos cargar esta información.</p>
      <Button variant="ghost" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
