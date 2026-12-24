import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { storyState } from "@/features/portal/story-providers";
import { CustomerStateBadge } from "./customer-state-badge";

const meta = {
  title: "Features/Portal/CustomerStateBadge",
  component: CustomerStateBadge,
  args: { state: storyState("pending_review", "Por revisar") },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof CustomerStateBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PendingReview: Story = {};

export const Returned: Story = { args: { state: storyState("returned", "Devuelto para corregir") } };

export const Received: Story = { args: { state: storyState("received", "Recibido · pedido 4123") } };

export const InProduction: Story = { args: { state: storyState("in_production", "En producción") } };

export const Ready: Story = { args: { state: storyState("ready", "Listo") } };

export const Delivered: Story = { args: { state: storyState("delivered", "Entregado") } };
