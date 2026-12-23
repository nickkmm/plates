import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

export function BackToSent() {
  return (
    <Link
      href="/portal/sent"
      className="-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-md pr-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:outline-3 focus-visible:outline-ring"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
      Volver a Enviados
    </Link>
  );
}
