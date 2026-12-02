"use client";

import type { LucideIcon } from "lucide-react";
import { Fragment } from "react";
import { KeyboardHint } from "@/components/keyboard-hint";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useReturnFocus } from "@/components/use-return-focus";
import type { Command } from "@/features/shell/commands";

export type PaletteCommand = Command & { icon?: LucideIcon };
export type PaletteGroup = { id: string; heading: string; commands: readonly PaletteCommand[] };

type CommandPaletteViewProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** Already filtered by the query; empty groups are not rendered. */
  groups: readonly PaletteGroup[];
  onSelect: (command: PaletteCommand) => void;
};

// The Ctrl+K palette. It filters nothing itself (cmdk's filter is off): the
// connected palette filters the navigation and the actions, and each
// registered source answers its own query.
export function CommandPaletteView({ open, onOpenChange, query, onQueryChange, groups, onSelect }: CommandPaletteViewProps) {
  const returnFocus = useReturnFocus();
  const visible = groups.filter((group) => group.commands.length > 0);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Buscar"
      description="Busca una pantalla o una acción y ábrela con Enter."
      commandProps={{ shouldFilter: false, loop: true, vimBindings: false, label: "Buscar pantallas y acciones" }}
      contentProps={returnFocus}
    >
      <CommandInput value={query} onValueChange={onQueryChange} placeholder="Pantalla o acción" />
      <CommandList aria-label="Resultados">
        <CommandEmpty>Sin resultados.</CommandEmpty>
        {visible.map((group, index) => (
          <Fragment key={group.id}>
            {index > 0 && <CommandSeparator alwaysRender />}
            <CommandGroup heading={group.heading}>
              {group.commands.map((command) => {
                const Icon = command.icon;
                return (
                  <CommandItem key={command.id} value={`${group.id}:${command.id}`} onSelect={() => onSelect(command)}>
                    {Icon && <Icon aria-hidden="true" />}
                    {command.label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </Fragment>
        ))}
      </CommandList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <KeyboardHint keys={["↑", "↓"]} /> Moverse
        </span>
        <span className="flex items-center gap-1.5">
          <KeyboardHint keys="Enter" /> Abrir
        </span>
        <span className="flex items-center gap-1.5">
          <KeyboardHint keys="Esc" /> Cerrar
        </span>
      </div>
    </CommandDialog>
  );
}
