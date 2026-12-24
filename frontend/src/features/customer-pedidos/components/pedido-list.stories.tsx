import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PedidoList } from "./pedido-list";
import { ATTENDED_SUMMARY, RETURNED_SUMMARY, storySummary } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoList",
  component: PedidoList,
  args: {
    tab: "to_attend",
    items: [storySummary(7), RETURNED_SUMMARY, ATTENDED_SUMMARY],
    selectedId: 8,
    error: null,
    onRetry: fn(),
    onSelect: fn(),
    onOpen: fn(),
  },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof PedidoList>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Rows: Story = {};
export const RowsDark: Story = { ...Rows, ...dark };

export const Loading: Story = { args: { items: undefined } };
export const LoadingDark: Story = { ...Loading, ...dark };

export const EmptyToAttend: Story = { args: { items: [] } };
export const EmptyToAttendDark: Story = { ...EmptyToAttend, ...dark };

export const EmptyReturned: Story = { args: { items: [], tab: "returned" } };
export const EmptyReturnedDark: Story = { ...EmptyReturned, ...dark };

export const EmptyAttended: Story = { args: { items: [], tab: "attended" } };
export const EmptyAttendedDark: Story = { ...EmptyAttended, ...dark };

export const Failed: Story = { args: { items: undefined, error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." } };
export const FailedDark: Story = { ...Failed, ...dark };
