"use client";

import { ChevronDownIcon, LogOutIcon, UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type UserMenuProps = {
  username: string;
  onLogout: () => void;
  /** While the logout request runs and the browser leaves. */
  pending?: boolean;
};

// The signed-in user and "Cerrar sesión". The name is the trigger's
// accessible name on every width; it shows from sm up, and in a tooltip on
// narrow screens, where the trigger is only an icon.
export function UserMenu({ username, onLogout, pending = false }: UserMenuProps) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="max-w-48 min-w-11 gap-2 border-transparent px-3" loading={pending}>
              {!pending && <UserIcon aria-hidden="true" />}
              <span className="sr-only truncate sm:not-sr-only">{username}</span>
              <ChevronDownIcon aria-hidden="true" className="hidden sm:block" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="sm:hidden">
          {username}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuItem className="min-h-11 px-3" disabled={pending} onSelect={onLogout}>
          <LogOutIcon aria-hidden="true" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
