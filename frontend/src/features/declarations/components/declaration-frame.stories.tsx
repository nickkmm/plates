import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeclarationFrame } from "./declaration-frame";

const meta = {
  title: "Features/Declarations/DeclarationFrame",
  component: DeclarationFrame,
  args: { children: <p>El contenido del paso.</p> },
} satisfies Meta<typeof DeclarationFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
