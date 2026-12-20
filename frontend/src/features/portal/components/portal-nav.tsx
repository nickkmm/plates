import Link from "next/link";
import { cn } from "@/lib/utils";

const ITEMS = [{ href: "/portal", label: "Mi pedido" }] as const;

export function PortalNav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Portal" className="border-b border-border bg-background">
      <ul className="mx-auto flex w-full max-w-[640px] gap-1 px-4">
        {ITEMS.map((item) => {
          const current = pathname === item.href;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center border-b-2 px-3 text-sm font-medium outline-none focus-visible:outline-3 focus-visible:outline-ring",
                  current ? "border-b-brand-yellow text-foreground" : "border-b-transparent text-muted-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
