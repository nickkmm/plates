import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PRODUCTION_STATUSES } from "@/features/production/schemas";
import { ProductionProgress } from "./production-progress";

const meta = {
  title: "Features/Production/ProductionProgress",
  component: ProductionProgress,
  args: { status: "ready" },
} satisfies Meta<typeof ProductionProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const AllSteps: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-3">
      {PRODUCTION_STATUSES.map((status) => (
        <ProductionProgress key={status} status={status} />
      ))}
    </div>
  ),
};

export const UnknownStatus: Story = { args: { status: "archived" } };

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-32">
        <Story />
      </div>
    ),
  ],
};
