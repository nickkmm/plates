import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PortalNav } from "./portal-nav";

const meta = {
  title: "Features/Portal/PortalNav",
  component: PortalNav,
  args: { pathname: "/portal" },
} satisfies Meta<typeof PortalNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Current: Story = {};

export const NotCurrent: Story = { args: { pathname: "/portal/enviados" } };
