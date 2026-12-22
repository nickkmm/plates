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

export const ManyPlates: Story = {};

export const OnePlate: Story = { args: { count: 1 } };

export const MissingPaymentMethod: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("button", { name: "Enviar pedido" }));
    await expect(body.getByText("Elige la forma de pago.")).toBeInTheDocument();
  },
};
