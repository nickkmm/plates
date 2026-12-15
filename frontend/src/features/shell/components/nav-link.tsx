import { cn } from "cn";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavItem } from "@/features/shell/nav";

type NavLinkProps = {
  item: NavItem;
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
  /** A count chip ("3 por revisar"); nothing for 0 or undefined. */
  count?: number;
};

// One sidebar entry. A legacy entry is a plain <a>, so the browser loads the
// Flask page; the others go through the Next router. In the icon rail the
// label stays as the accessible name and shows in a tooltip; the count is a
// small chip on the icon there.
export function NavLink({ item, active, collapsed = false, onNavigate, count }: NavLinkProps) {
  const Icon = item.icon;
  const shownCount = count !== undefined && count > 0 ? count : null;
  const name = shownCount === null ? item.label : `${item.label}, ${shownCount} ${item.countLabel ?? ""}`.trim();
  const className = cn(
    "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-foreground hover:bg-muted focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring",
    active &&
      "bg-muted font-semibold before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary",
    collapsed && "justify-center px-0",
  );
  const content = (
    <>
      <span className="relative shrink-0">
        <Icon aria-hidden="true" className="size-5" />
        {collapsed && shownCount !== null && (
          <span
            aria-hidden="true"
            className="absolute -top-2 -right-2.5 min-w-4 rounded-full bg-foreground px-1 text-center text-[0.625rem] leading-4 font-semibold text-background tabular-nums"
          >
            {shownCount}
          </span>
        )}
      </span>
      <span className={cn("flex-1 truncate", collapsed && "sr-only")}>
        {item.label}
        {shownCount !== null && <span className="sr-only">, {shownCount} {item.countLabel}</span>}
      </span>
      {!collapsed && shownCount !== null && (
        <span aria-hidden="true" className="min-w-6 rounded-full bg-foreground px-1.5 text-center text-xs leading-5 font-semibold text-background tabular-nums">
          {shownCount}
        </span>
      )}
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
        {name}
      </TooltipContent>
    </Tooltip>
  );
}
