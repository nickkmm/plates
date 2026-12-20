import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { initialPortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { StoryProviders } from "@/features/portal/story-providers";
import { NewLineForm } from "./new-line-form";

const meta = {
  title: "Features/Portal/NewLineForm",
  component: NewLineForm,
  args: { onFailure: fn() },
} satisfies Meta<typeof NewLineForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
};

export const Errors: Story = {
  decorators: [
    (Story) => (
      <StoryProviders state={{ ...initialPortalPedidoState, newLine: { ...initialPortalPedidoState.newLine, submitted: true } }}>
        <div className="max-w-[640px]">
          <Story />
        </div>
      </StoryProviders>
    ),
  ],
};
