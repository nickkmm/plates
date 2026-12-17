import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { RejectDialog } from "./reject-dialog";

const meta = {
  title: "Features/Declarations/RejectDialog",
  component: RejectDialog,
  args: { declarationId: 12, open: true, onOpenChange: fn(), onSubmit: fn(), saving: false },
} satisfies Meta<typeof RejectDialog>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Open: Story = {};
export const OpenDark: Story = { ...Open, ...dark };

/** The API refused the reason. */
export const ReasonError: Story = { args: { noteError: "Escribe una nota explicando el rechazo." } };
export const ReasonErrorDark: Story = { ...ReasonError, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };

export const Closed: Story = { args: { open: false } };
export const ClosedDark: Story = { ...Closed, ...dark };
