import { FormBanner } from "@/components/form-banner";
import { Button } from "@/components/ui/button";

export function FormLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <FormBanner message={message} />
      <Button type="button" variant="primary" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
