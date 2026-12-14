import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InventoryNoPermission } from "./inventory-no-permission";

const meta = {
  title: "Features/Inventory/InventoryNoPermission",
  component: InventoryNoPermission,
} satisfies Meta<typeof InventoryNoPermission>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoPermission: Story = {};
