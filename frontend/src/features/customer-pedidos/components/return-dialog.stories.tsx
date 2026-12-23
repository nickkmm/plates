import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ReturnDialog } from "./return-dialog";

const meta = {
  title: "Features/CustomerPedidos/ReturnDialog",
  component: ReturnDialog,
  args: {
    pedidoNumber: "P-0007",
    open: true,
    onOpenChange: fn(),
    onSubmit: fn(),
    onEdit: fn(),
    saving: false,
    error: null,
    focusAfterReturn: fn(),
  },
} satisfies Meta<typeof ReturnDialog>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Open: Story = {};
export const OpenDark: Story = { ...Open, ...dark };

export const NoteError: Story = { args: { error: { message: "Revisa los campos.", fields: { return_note: "Escribe qué debe corregir el cliente antes de devolver el pedido." } } } };
export const NoteErrorDark: Story = { ...NoteError, ...dark };

export const Failed: Story = { args: { error: { message: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.", fields: {} } } };
export const FailedDark: Story = { ...Failed, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };

export const Closed: Story = { args: { open: false } };
export const ClosedDark: Story = { ...Closed, ...dark };
