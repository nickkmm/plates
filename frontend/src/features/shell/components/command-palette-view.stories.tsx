import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CalculatorIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { filterCommands } from "@/features/shell/commands";
import { NAV_GROUPS } from "@/features/shell/nav";
import { CommandPaletteView, type PaletteGroup } from "./command-palette-view";
import { SearchButton } from "./search-button";

const NAVIGATION = NAV_GROUPS.flatMap((group) => group.items);
const ACTIONS = [
  { id: "new-order", label: "Nuevo pedido", href: "/orders/new", legacy: false, icon: PlusIcon },
  { id: "today-cash-summary", label: "Cuadre de hoy", href: "/cash-summary", legacy: false, icon: CalculatorIcon },
];
// The orders source answers its own query (an order number or a plate).
const ORDERS = [
  { id: "4127", label: "Pedido 4127, TRANSITOS SAS", href: "/orders?order=4127" },
  { id: "4130", label: "Pedido 4130, MARIA LOPEZ", href: "/orders?order=4130" },
];

function Example({ initialQuery = "", withSource = false }: { initialQuery?: string; withSource?: boolean }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const groups: PaletteGroup[] = [
    { id: "go-to", heading: "Ir a", commands: filterCommands(NAVIGATION, query) },
    { id: "actions", heading: "Acciones", commands: filterCommands(ACTIONS, query) },
    ...(withSource ? [{ id: "source-orders", heading: "Pedidos", commands: ORDERS }] : []),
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
export const WithRegisteredGroup: Story = { render: () => <Example initialQuery="ABC12" withSource /> };
