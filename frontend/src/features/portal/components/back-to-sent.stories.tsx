import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BackToSent } from "./back-to-sent";

const meta = {
  title: "Features/Portal/BackToSent",
  component: BackToSent,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof BackToSent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
