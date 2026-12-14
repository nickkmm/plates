import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ProductionTable } from "./production-table";
import { MANY_PLATES, TODAY, dayFromToday, storyOrder } from "./story-fixtures";

const ORDERS = [
  storyOrder(1, { delivery_date: dayFromToday(-1), has_declaration: true }),
  storyOrder(2, { status: "in_progress", delivery_date: TODAY, customer: "MARIA LOPEZ" }),
  storyOrder(3, { status: "ready", delivery_date: null, plates: MANY_PLATES, customer: "GESTORES DEL VALLE LTDA" }),
  storyOrder(4, { status: "delivered", customer: "PTO.V" }),
];

const meta = {
  title: "Features/Production/ProductionTable",
  component: ProductionTable,
  args: { orders: ORDERS, today: TODAY, onOpen: fn(), onRetry: fn(), onClearFilters: fn() },
} satisfies Meta<typeof ProductionTable>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Default: Story = {};
export const DefaultDark: Story = { ...Default, ...dark };

export const Loading: Story = { args: { orders: [], loading: true } };
export const LoadingDark: Story = { ...Loading, ...dark };

export const Empty: Story = { args: { orders: [] } };
export const EmptyDark: Story = { ...Empty, ...dark };

export const FilteredEmpty: Story = { args: { orders: [], filtered: true } };
export const FilteredEmptyDark: Story = { ...FilteredEmpty, ...dark };

export const LoadError: Story = { args: { orders: [], error: "Revisa tu conexión e inténtalo de nuevo." } };
export const LoadErrorDark: Story = { ...LoadError, ...dark };
