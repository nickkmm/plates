import { Button } from "@/components/ui/button";

type LoadErrorNoticeProps = {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
};

// Data a part of the form needs didn't load: what happened and "Reintentar".
export function LoadErrorNotice({ message, onRetry, retrying = false }: LoadErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger bg-danger-tint px-3 py-2.5 text-sm leading-normal text-danger"
    >
      <p className="min-w-0 flex-1 basis-60">{message}</p>
      <Button variant="ghost" loading={retrying} onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}
