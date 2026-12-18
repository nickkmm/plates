import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SendProgress } from "./send-progress";
import { StepNavigation } from "./step-navigation";

const meta = {
  title: "Features/Declarations/StepNavigation",
  component: StepNavigation,
  args: { submitLabel: "Siguiente" },
} satisfies Meta<typeof StepNavigation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstStep: Story = {};

export const MiddleStep: Story = { args: { onBack: fn() } };

export const LastStep: Story = { args: { onBack: fn(), submitLabel: "Enviar declaración" } };

export const Sending: Story = {
  args: { onBack: fn(), submitLabel: "Enviar declaración", sending: true, children: <SendProgress percent={42} /> },
};
