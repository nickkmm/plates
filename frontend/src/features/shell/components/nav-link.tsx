import { cn } from "cn";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavEntry } from "@/features/shell/nav";

type NavLinkProps = {
  item: NavEntry;
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
};

// One sidebar entry. A legacy entry is a plain <a>, so the browser loads the
// Flask page; the others go through the Next router. In the icon rail the
// label stays as the accessible name and shows in a tooltip.
export function NavLink({ item, active, collapsed = false, onNavigate }: NavLinkProps) {
  const Icon = item.icon;
  const className = cn(
    "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-foreground hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
    active &&
      "bg-muted font-semibold before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary",
    collapsed && "justify-center px-0",
  );
  const content = (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
    </>
  );
  const link = item.legacy ? (
    <a href={item.href} aria-current={active ? "page" : undefined} className={className} onClick={onNavigate}>
      {content}
    </a>
  ) : (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={className} onClick={onNavigate}>
      {content}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}
