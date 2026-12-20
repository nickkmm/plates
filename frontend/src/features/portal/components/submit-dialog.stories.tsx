import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { StoryProviders } from "@/features/portal/story-providers";
import { SubmitDialog } from "./submit-dialog";

const meta = {
  title: "Features/Portal/SubmitDialog",
  component: SubmitDialog,
  args: { open: true, onOpenChange: fn(), count: 11 },
  decorators: [(Story) => <StoryProviders><Story /></StoryProviders>],
} satisfies Meta<typeof SubmitDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PaymentMethod: Story = {};

export const Confirmation: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("radio", { name: "TRANSFERENCIA" }));
    await userEvent.click(body.getByRole("button", { name: "Continuar" }));
    await expect(body.getByText(/Vas a enviar 11 placas/)).toBeInTheDocument();
  },
};

export const OnePlate: Story = {
  args: { count: 1 },
  play: Confirmation.play,
};
