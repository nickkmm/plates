import { FileSignatureIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// The order has a sworn declaration linked: an icon and its words.
export function DeclarationIndicator({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}>
      <FileSignatureIcon aria-hidden="true" className="size-3.5 shrink-0" />
      Con declaración
    </span>
  );
}
