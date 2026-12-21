import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlatesPerNumberField } from "./plates-per-number-field";

const meta = {
  title: "Features/Portal/PlatesPerNumberField",
  component: PlatesPerNumberField,
  args: { id: "story", value: "2", onChange: fn(), onBlur: fn() },
} satisfies Meta<typeof PlatesPerNumberField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Two: Story = {};

export const One: Story = { args: { value: "1" } };
