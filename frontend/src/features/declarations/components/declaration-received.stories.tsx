import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeclarationReceived } from "./declaration-received";

const meta = {
  title: "Features/Declarations/DeclarationReceived",
  component: DeclarationReceived,
} satisfies Meta<typeof DeclarationReceived>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
