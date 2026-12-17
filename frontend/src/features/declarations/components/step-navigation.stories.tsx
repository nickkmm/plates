import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { StepNavigation } from "./step-navigation";

const meta = {
  title: "Features/Declarations/StepNavigation",
  component: StepNavigation,
  args: { hasNext: true },
} satisfies Meta<typeof StepNavigation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstStep: Story = {};

export const MiddleStep: Story = { args: { onBack: fn() } };

export const LastBuiltStep: Story = { args: { onBack: fn(), hasNext: false } };
