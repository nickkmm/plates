"use client";

import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarNav } from "@/features/shell/components/sidebar-nav";
import type { NavGroup } from "@/features/shell/nav";

// Below the lg breakpoint: the menu button and the navigation in a drawer
// from the left. Radix traps focus, closes on Esc and returns focus to the
// button; choosing an entry closes it too.
export function MobileNav({
  groups,
  pathname,
  counts,
}: {
  groups: readonly NavGroup[];
  pathname: string | null;
  counts?: Readonly<Record<string, number | undefined>>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="border-transparent lg:hidden" aria-label="Abrir menú">
              <MenuIcon aria-hidden="true" />
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Abrir menú</TooltipContent>
      </Tooltip>
      <SheetContent side="left" closeLabel="Cerrar menú" className="w-72 gap-0 p-0" aria-describedby={undefined}>
        <SheetHeader className="border-b pr-16">
          <SheetTitle className="text-base font-semibold">Menú</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav groups={groups} pathname={pathname} counts={counts} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
