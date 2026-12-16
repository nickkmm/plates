import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { KpiTiles, KpiTilesSkeleton } from "./kpi-tiles";

const meta = {
  title: "Features/Dashboard/KpiTiles",
  component: KpiTiles,
  args: { kpis: DASHBOARD.kpis },
} satisfies Meta<typeof KpiTiles>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NothingToday: Story = {
  args: {
    kpis: {
      orders_today: { count: 0, difference: 0 },
      plates_to_deliver: { plates: 0, orders: 0 },
      overdue_deliveries: { count: 0 },
      cash_today: { total: 0, orders: 0 },
    },
  },
};

export const CashOnly: Story = { args: { kpis: { cash_today: DASHBOARD.kpis.cash_today } } };

export const Loading: Story = { render: () => <KpiTilesSkeleton count={4} /> };

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
