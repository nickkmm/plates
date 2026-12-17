import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CompanyHeader } from "./company-header";

const meta = {
  title: "Features/Declarations/CompanyHeader",
  component: CompanyHeader,
} satisfies Meta<typeof CompanyHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
