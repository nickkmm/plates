import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "./page-header";
import { Button } from "./ui/button";

const meta = {
  title: "Components/PageHeader",
  component: PageHeader,
  args: { title: "Pedidos", description: "Todos los pedidos del punto de venta." },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithActions: Story = {
  args: {
    actions: (
      <>
        <Button variant="ghost">Exportar</Button>
        <Button variant="primary">
          <PlusIcon aria-hidden="true" />
          Nuevo pedido
        </Button>
      </>
    ),
  },
};

export const LongTitle: Story = {
  args: {
    title:
      "Declaraciones juramentadas pendientes de revisión de la Secretaría de Movilidad de Envigado",
    actions: <Button variant="primary">Revisar siguiente</Button>,
  },
};
