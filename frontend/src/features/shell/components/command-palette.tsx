"use client";

import { useQueries } from "@tanstack/react-query";
import { CalculatorIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  CommandPaletteView,
  type PaletteCommand,
  type PaletteGroup,
} from "@/features/shell/components/command-palette-view";
import { commandKeys, filterCommands, permittedSources } from "@/features/shell/commands";
import { useCommandPalette } from "@/features/shell/context/command-palette-context";
import { useCommandSources } from "@/features/shell/hooks/use-command-sources";
import { HOME_ITEM, visibleNavGroups } from "@/features/shell/nav";
import { useSession } from "@/lib/auth";

// The two actions of docs/FRONTEND.md, "App shell", each behind its permission.
const ACTIONS: readonly (PaletteCommand & { permission: string })[] = [
  { id: "new-order", label: "Nuevo pedido", href: "/orders/new", legacy: false, icon: PlusIcon, permission: "orders.capture" },
  { id: "today-cash-summary", label: "Cuadre de hoy", href: "/cash-summary", legacy: false, icon: CalculatorIcon, permission: "cash_summary.view" },
];

// The palette, connected: "Ir a" (Inicio and every entry the user may open), "Acciones"
// and one group per registered source the user holds the permission for.
export function CommandPalette() {
  const { open, setOpen } = useCommandPalette();
  const { permissions } = useSession();
  const router = useRouter();
  const [query, setQuery] = useState("");
  // Each opening starts with an empty search.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setQuery("");
  }

  const sources = permittedSources(useCommandSources(), permissions);
  const results = useQueries({
    queries: sources.map((source) => ({
      queryKey: commandKeys.source(source.id, query),
      queryFn: async () => [...(await source.getCommands(query))],
      enabled: open,
    })),
  });

  const navGroups = visibleNavGroups(permissions);
  const navigation: PaletteCommand[] = [
    ...(navGroups.length > 0 ? [HOME_ITEM] : []),
    ...navGroups.flatMap((group) => group.items.map((item) => ({ ...item, keywords: [group.label] }))),
  ];
  const groups: PaletteGroup[] = [
    { id: "go-to", heading: "Ir a", commands: filterCommands(navigation, query) },
    {
      id: "actions",
      heading: "Acciones",
      commands: filterCommands(
        ACTIONS.filter((action) => permissions.has(action.permission)),
        query,
      ),
    },
    ...sources.map((source, index) => ({
      id: `source-${source.id}`,
      heading: source.heading,
      commands: results[index]?.data ?? [],
    })),
  ];

  function handleSelect(command: PaletteCommand) {
    setOpen(false);
    if (command.legacy) window.location.assign(command.href);
    else router.push(command.href);
  }

  return (
    <CommandPaletteView
      open={open}
      onOpenChange={setOpen}
      query={query}
      onQueryChange={setQuery}
      groups={groups}
      onSelect={handleSelect}
    />
  );
}
