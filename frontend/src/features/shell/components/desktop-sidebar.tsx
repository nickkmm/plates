import { cn } from "cn";
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarNav } from "@/features/shell/components/sidebar-nav";
import type { NavGroup } from "@/features/shell/nav";

type DesktopSidebarProps = {
  groups: readonly NavGroup[];
  pathname: string | null;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  counts?: Readonly<Record<string, number | undefined>>;
};

// The sidebar from the lg breakpoint up, expanded or as an icon rail. Below
// lg it is hidden and the top bar's menu button opens the same navigation.
export function DesktopSidebar({ groups, pathname, collapsed, onCollapsedChange, counts }: DesktopSidebarProps) {
  const label = collapsed ? "Expandir menú" : "Contraer menú";
  const Icon = collapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;

  return (
    <aside
      className={cn(
        "sticky top-14 hidden h-[calc(100dvh-3.5rem)] shrink-0 flex-col gap-2 overflow-y-auto border-r bg-sidebar p-3 lg:flex",
        collapsed ? "w-[4.25rem]" : "w-64",
      )}
    >
      <div className={cn("flex", collapsed ? "justify-center" : "justify-end")}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="border-transparent"
              aria-label={label}
              aria-expanded={!collapsed}
              aria-controls="shell-sidebar-nav"
              onClick={() => onCollapsedChange(!collapsed)}
            >
              <Icon aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            {label}
          </TooltipContent>
        </Tooltip>
      </div>
      <SidebarNav id="shell-sidebar-nav" groups={groups} pathname={pathname} collapsed={collapsed} counts={counts} />
    </aside>
  );
}
