import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { summaryOrder } from "./story-fixtures";
import { OrdersTable } from "./orders-table";

const CUSTOMERS = ["TRANSITOS SAS", "MARIA LOPEZ", "GESTORES DEL VALLE LTDA", "PTO.V", "JUAN PEREZ"];
const STATUSES = ["pending", "in_progress", "ready", "delivered"];
const PAYMENTS = ["EFECTIVO", "TRANSFERENCIA", "CRÉDITO", null];

function makeOrders(count: number) {
  return Array.from({ length: count }, (_, index) =>
    summaryOrder(index + 1, {
      customer: CUSTOMERS[index % CUSTOMERS.length],
      cities: index % 4 === 3 ? [] : index % 3 === 0 ? ["PALMIRA", "CALI"] : ["PALMIRA"],
      plate_count: (index % 5) + 1,
      total: ((index % 5) + 1) * 65000,
      payment_method: PAYMENTS[index % PAYMENTS.length],
      production_status: STATUSES[index % STATUSES.length],
    }),
  );
}

const meta = {
  title: "Features/Orders/OrdersTable",
  component: OrdersTable,
  args: { orders: makeOrders(6), onOpen: fn(), onRetry: fn(), onClearFilters: fn() },
} satisfies Meta<typeof OrdersTable>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The API's default limit: the line under the table says only the newest are shown. */
export const ManyRows: Story = { args: { orders: makeOrders(50) } };

export const OneRow: Story = { args: { orders: makeOrders(1) } };

export const Loading: Story = { args: { orders: [], loading: true } };

export const Empty: Story = { args: { orders: [] } };

export const FilteredEmpty: Story = { args: { orders: [], filtered: true } };

export const ErrorState: Story = {
  name: "Error",
  args: { orders: [], error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

export const LongCustomerName: Story = {
  args: {
    orders: makeOrders(3).map((order, index) =>
      index === 0 ? { ...order, customer: "SECRETARIA DE MOVILIDAD DEL MUNICIPIO DE SAN JOSE DE LOS CAMPANOS SEDE PRINCIPAL" } : order,
    ),
  },
};

export const DuplicateMarker: Story = {
  args: { orders: makeOrders(3).map((order, index) => (index === 1 ? { ...order, is_possible_duplicate: true } : order)) },
};
