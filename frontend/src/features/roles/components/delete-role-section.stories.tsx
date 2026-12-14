import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { BODEGA_ONE_USER, BODEGA_WITH_USERS, DESPACHOS, PRODUCTION } from "../story-fixtures";
import { DeleteRoleSection } from "./delete-role-section";

const meta = {
  title: "Features/Roles/DeleteRoleSection",
  component: DeleteRoleSection,
  args: { role: DESPACHOS, onDelete: fn() },
} satisfies Meta<typeof DeleteRoleSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CustomWithoutUsers: Story = {};

export const CustomWithOneUser: Story = { args: { role: BODEGA_ONE_USER } };

export const CustomWithUsers: Story = { args: { role: BODEGA_WITH_USERS } };

export const System: Story = { args: { role: PRODUCTION } };
