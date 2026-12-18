import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LegalText } from "./legal-text";

const meta = {
  title: "Features/Declarations/LegalText",
  component: LegalText,
} satisfies Meta<typeof LegalText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
