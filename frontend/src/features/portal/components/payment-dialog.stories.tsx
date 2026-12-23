import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PaymentDialog } from "./payment-dialog";

const meta = {
  title: "Features/Portal/PaymentDialog",
  component: PaymentDialog,
  args: {
    open: true,
    title: "Enviar a INGSE",
    description: "Vas a enviar 11 placas. Después de enviarlo ya no puedes cambiarlo.",
    sendLabel: "Enviar pedido",
    sending: false,
    onClose: fn(),
    onSend: async () => false,
  },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof PaymentDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NothingChosen: Story = {};

export const StoredMethod: Story = { args: { storedMethod: "EFECTIVO" } };

export const Sending: Story = { args: { storedMethod: "EFECTIVO", sending: true } };

export const Failed: Story = { args: { storedMethod: "EFECTIVO", error: "Algo salió mal. Intenta de nuevo en unos minutos." } };
