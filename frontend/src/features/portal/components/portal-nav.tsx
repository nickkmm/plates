import Link from "next/link";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/portal", label: "Mi pedido", hasDetails: false },
  { href: "/portal/sent", label: "Enviados", hasDetails: true },
] as const;

export function PortalNav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Portal" className="border-b border-border bg-background px-4 sm:px-6">
      <ul className="mx-auto flex w-full max-w-[640px] gap-6 lg:max-w-[1080px]">
        {ITEMS.map((item) => {
          const current = pathname === item.href || (item.hasDetails && pathname.startsWith(`${item.href}/`));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center border-b-2 text-sm font-medium outline-none focus-visible:outline-3 focus-visible:outline-ring",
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
