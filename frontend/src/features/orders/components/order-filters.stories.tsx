import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { OrderFilters } from "./order-filters";

const meta = {
  title: "Features/Orders/OrderFilters",
  component: OrderFilters,
  args: {
    search: "",
    onSearchChange: fn(),
    customer: "",
    onCustomerChange: fn(),
    companies: [{ id: 30, name: "FLOTA ANDINA SAS" }],
    company: null,
    onCompanyChange: fn(),
    range: null,
    onRangeChange: fn(),
    paymentMethod: null,
    onPaymentMethodChange: fn(),
    status: null,
    onStatusChange: fn(),
    open: false,
    onOpenChange: fn(),
    exportHref: "/api/orders/export.xlsx",
    onClear: fn(),
  },
} satisfies Meta<typeof OrderFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};

export const Open: Story = { args: { open: true } };

export const WithValues: Story = {
  args: {
    open: true,
    search: "ABC123",
    customer: "transitos",
    range: { from: "2026-12-01", to: "2026-12-07" },
    paymentMethod: "EFECTIVO",
    status: "ready",
    exportHref: "/api/orders/export.xlsx?from=2026-12-01&to=2026-12-07&customer=transitos&payment_method=EFECTIVO&production_status=ready&q=ABC123",
  },
};
