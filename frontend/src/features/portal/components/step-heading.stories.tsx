import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StepHeading } from "./step-heading";

const meta = {
  title: "Features/Portal/StepHeading",
  component: StepHeading,
  args: { id: "story", step: 1, children: "Agrega las placas" },
} satisfies Meta<typeof StepHeading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const First: Story = {};

export const Second: Story = { args: { step: 2, children: "Revisa y envía" } };
