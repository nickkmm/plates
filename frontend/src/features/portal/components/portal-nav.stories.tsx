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

export const Sent: Story = { args: { pathname: "/portal/sent" } };

export const SentDetail: Story = { args: { pathname: "/portal/sent/12" } };
