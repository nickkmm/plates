import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BlockLink } from "./block-link";
import { DashboardBlock } from "./dashboard-block";

const meta = {
  title: "Features/Dashboard/DashboardBlock",
  component: DashboardBlock<string>,
  args: {
    title: "Producción",
    action: <BlockLink href="/production">Abrir tablero</BlockLink>,
    lines: 4,
    loading: false,
    failed: false,
    onRetry: () => {},
    value: "8 pedidos en realización",
    children: (value) => <p className="text-sm">{value}</p>,
  },
} satisfies Meta<typeof DashboardBlock<string>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = { args: { loading: true } };

export const Failed: Story = { args: { failed: true } };

export const FailedDark: Story = { ...Failed, globals: { theme: "dark" } };
