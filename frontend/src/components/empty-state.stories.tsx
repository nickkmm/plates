import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { EmptyState } from "./empty-state";
import { Button } from "./ui/button";

const meta = {
  title: "Components/EmptyState",
  component: EmptyState,
  args: { message: "Sin pedidos para hoy" },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAction: Story = { args: { action: <Button variant="primary">Nuevo pedido</Button> } };

export const WithoutAction: Story = { args: { message: "Ninguna placa coincide con la búsqueda" } };
