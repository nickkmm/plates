import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ProductionFilters } from "./production-filters";

const meta = {
  title: "Features/Production/ProductionFilters",
  component: ProductionFilters,
  args: {
    search: "",
    onSearchChange: () => {},
    customer: "",
    onCustomerChange: () => {},
    range: null,
    onRangeChange: () => {},
    linkedFilter: null,
    onRemoveLinkedFilter: () => {},
    open: false,
    onOpenChange: () => {},
    onClear: () => {},
  },
} satisfies Meta<typeof ProductionFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const ByStatus: Story = { args: { linkedFilter: "Estado: Lista para entregar" } };

export const Overdue: Story = { args: { linkedFilter: "Entregas vencidas" } };

export const OverdueNarrow: Story = { ...Overdue, globals: { viewport: { value: "mobile1" } } };

export const OverdueDark: Story = { ...Overdue, globals: { theme: "dark" } };
