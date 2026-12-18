import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { OrderEditFooter } from "./order-edit-footer";

// The edit-mode footer of the order panel.
const meta = {
  title: "Features/Orders/OrderEditFooter",
  component: OrderEditFooter,
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-lg border bg-background p-4">
        <Story />
      </div>
    ),
  ],
  args: { formId: "story", onCancel: fn(), saving: false },
} satisfies Meta<typeof OrderEditFooter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const ReadyDark: Story = { globals: { theme: "dark" } };
export const Saving: Story = { args: { saving: true } };
