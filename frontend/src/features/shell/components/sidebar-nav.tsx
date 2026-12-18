import { cn } from "cn";
import { NavLink } from "@/features/shell/components/nav-link";
import { activeNavEntry, HOME_ITEM, type NavGroup } from "@/features/shell/nav";

type SidebarNavProps = {
  groups: readonly NavGroup[];
  pathname: string | null;
  collapsed?: boolean;
  onNavigate?: () => void;
  id?: string;
  /** Counts by entry id (the declarations waiting for review). */
  counts?: Readonly<Record<string, number | undefined>>;
};

// The navigation: Inicio, for whoever can open some screen, then the entries
// grouped by work area. The sidebar and the mobile drawer render the same
// component. Collapsed, the headings stay for screen readers and a rule
// separates the groups.
export function SidebarNav({ groups, pathname, collapsed = false, onNavigate, id, counts }: SidebarNavProps) {
  const activeId = activeNavEntry(pathname)?.id;
  return (
    <nav id={id} aria-label="Principal" className="flex flex-col gap-4">
      {groups.length > 0 && (
        <NavLink
          item={HOME_ITEM}
          active={activeId === HOME_ITEM.id}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      )}
      {groups.map((group) => (
        <div key={group.id} className={cn("flex flex-col gap-1", collapsed && "border-t pt-4")}>
          <h2 className={cn("px-3 text-xs font-medium text-muted-foreground", collapsed && "sr-only")}>
            {group.label}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.id}>
                <NavLink
                  item={item}
                  active={activeId === item.id}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                  count={counts?.[item.id]}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
