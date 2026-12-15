import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CalculatorIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { filterCommands } from "@/features/shell/commands";
import { NAV_GROUPS } from "@/features/shell/nav";
import { CommandPaletteView, type PaletteGroup } from "./command-palette-view";
import { SearchButton } from "./search-button";

const NAVIGATION = NAV_GROUPS.flatMap((group) => group.items);
const ACTIONS = [
  { id: "new-order", label: "Nuevo pedido", href: "/ingest", legacy: true, icon: PlusIcon },
  { id: "today-cash-summary", label: "Cuadre de hoy", href: "/cash-summary", legacy: false, icon: CalculatorIcon },
];
const PLATES = [
  { id: "abc123", label: "ABC123, pedido 4127", href: "/records?q=ABC123" },
  { id: "abc12d", label: "ABC12D, pedido 4130", href: "/records?q=ABC12D" },
];

function Example({ initialQuery = "", withSource = false }: { initialQuery?: string; withSource?: boolean }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const groups: PaletteGroup[] = [
    { id: "go-to", heading: "Ir a", commands: filterCommands(NAVIGATION, query) },
    { id: "actions", heading: "Acciones", commands: filterCommands(ACTIONS, query) },
    ...(withSource ? [{ id: "plates", heading: "Placas", commands: filterCommands(PLATES, query) }] : []),
  ];
  return (
    <>
      <SearchButton keys={["Ctrl", "K"]} onClick={() => setOpen(true)} />
      <CommandPaletteView
        open={open}
        onOpenChange={setOpen}
        query={query}
        onQueryChange={setQuery}
        groups={groups}
        onSelect={() => setOpen(false)}
      />
    </>
  );
}

const meta = {
  title: "Features/Shell/CommandPalette",
  component: CommandPaletteView,
  args: { open: true, onOpenChange: () => {}, query: "", onQueryChange: () => {}, groups: [], onSelect: () => {} },
} satisfies Meta<typeof CommandPaletteView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithResults: Story = { render: () => <Example /> };

export const NoResults: Story = { render: () => <Example initialQuery="zzz" /> };

/** A source added with registerCommands, under its own heading. */
export const WithRegisteredGroup: Story = { render: () => <Example initialQuery="abc" withSource /> };
