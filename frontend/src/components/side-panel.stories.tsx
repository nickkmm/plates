import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { SidePanel } from "./side-panel";
import { Button } from "./ui/button";

const LINES = Array.from({ length: 40 }, (_, index) => `Placa ${index + 1}: ABC${String(100 + index)}, CARRO PARTICULAR`);

function OpenExample() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Ver pedido</Button>
      <SidePanel
        open={open}
        onOpenChange={setOpen}
        title="Pedido 4127"
        description="Tránsito de Envigado, 12/11/2026"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary">Guardar</Button>
          </>
        }
      >
        <ul className="flex flex-col gap-2 text-sm">
          {LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </SidePanel>
    </>
  );
}

const ROWS = Array.from({ length: 80 }, (_, index) => 4100 + index);

// Scroll the list, open a row, then close: the list stays where it was and
// focus goes back to the row's button.
function FromLongListExample() {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <>
      <ul className="flex flex-col gap-1">
        {ROWS.map((number) => (
          <li key={number}>
            <Button variant="ghost" className="w-full justify-start" onClick={() => setSelected(number)}>
              Pedido {number}
            </Button>
          </li>
        ))}
      </ul>
      <SidePanel
        open={selected !== null}
        onOpenChange={(open) => !open && setSelected(null)}
        title={`Pedido ${selected ?? ""}`}
      >
        <p className="text-sm">Detalle del pedido {selected}.</p>
      </SidePanel>
    </>
  );
}

const meta = {
  title: "Components/SidePanel",
  component: SidePanel,
  args: { open: true, onOpenChange: () => {}, title: "Pedido 4127" },
} satisfies Meta<typeof SidePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = { render: () => <OpenExample /> };

export const FromLongList: Story = { render: () => <FromLongListExample /> };
