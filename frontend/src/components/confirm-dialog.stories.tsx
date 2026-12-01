import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ConfirmDialog } from "./confirm-dialog";
import { Button } from "./ui/button";

function Example({ loading = false }: { loading?: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Eliminar pedido
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Eliminar el pedido 4127?"
        description="Se borran sus 3 placas y los pagos registrados. No se puede deshacer."
        confirmLabel="Eliminar pedido"
        onConfirm={() => setOpen(false)}
        loading={loading}
      />
    </>
  );
}

const meta = {
  title: "Components/ConfirmDialog",
  component: ConfirmDialog,
  args: {
    open: true,
    onOpenChange: () => {},
    title: "¿Eliminar el pedido 4127?",
    description: "Se borran sus 3 placas.",
    confirmLabel: "Eliminar pedido",
    onConfirm: () => {},
  },
} satisfies Meta<typeof ConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = { render: () => <Example /> };

export const Loading: Story = { render: () => <Example loading /> };
