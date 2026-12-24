import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PedidoRow } from "./pedido-row";
import { ATTENDED_SUMMARY, RETURNED_SUMMARY, storySummary } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoRow",
  component: PedidoRow,
  args: { pedido: storySummary(7), selected: false, onSelect: fn(), onOpen: fn() },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof PedidoRow>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const ToAttend: Story = {};
export const ToAttendDark: Story = { ...ToAttend, ...dark };

export const Selected: Story = { args: { selected: true } };
export const SelectedDark: Story = { ...Selected, ...dark };

export const Returned: Story = { args: { pedido: RETURNED_SUMMARY } };
export const ReturnedDark: Story = { ...Returned, ...dark };

export const Attended: Story = { args: { pedido: ATTENDED_SUMMARY } };
export const AttendedDark: Story = { ...Attended, ...dark };

export const WithoutCustomer: Story = { args: { pedido: storySummary(7, { customer: null }) } };
export const WithoutCustomerDark: Story = { ...WithoutCustomer, ...dark };
