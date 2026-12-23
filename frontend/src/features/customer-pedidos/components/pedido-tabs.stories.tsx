import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PedidoTabs } from "./pedido-tabs";

const meta = {
  title: "Features/CustomerPedidos/PedidoTabs",
  component: PedidoTabs,
  args: { tab: "to_attend", counts: { to_attend: 3, returned: 1, attended: 24 }, hrefFor: (tab) => `/customer-pedidos?tab=${tab}`, onSelect: fn() },
} satisfies Meta<typeof PedidoTabs>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const ToAttend: Story = {};
export const ToAttendDark: Story = { ...ToAttend, ...dark };

export const Attended: Story = { args: { tab: "attended" } };
export const AttendedDark: Story = { ...Attended, ...dark };

export const WithoutCounts: Story = { args: { counts: undefined } };
export const WithoutCountsDark: Story = { ...WithoutCounts, ...dark };
