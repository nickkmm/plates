import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/format";
import { createDataTableColumnHelper, DataTable } from ".";

type Order = {
  id: string;
  number: number;
  customer: string;
  status: string;
  total: number;
  date: string;
};

const STATUS_TONES: Record<string, StatusTone> = {
  "Por realizar": "neutral",
  "En realización": "info",
  "Lista para entregar": "success",
  Entregada: "warning",
};
const STATUSES = Object.keys(STATUS_TONES);
const CUSTOMERS = ["Tránsito de Envigado", "Juan Pérez", "Motos del Sur S.A.S.", "Ana Gómez"];

function makeOrders(count: number): Order[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(4100 + index),
    number: 4100 + index,
    customer: CUSTOMERS[index % CUSTOMERS.length],
    status: STATUSES[index % STATUSES.length],
    total: 65000 + ((index * 7919) % 20) * 5000,
    date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
  }));
}

const helper = createDataTableColumnHelper<Order>();
const columns = helper.columns([
  helper.accessor("number", { header: "N.º de pedido" }),
  helper.accessor("customer", { header: "Cliente" }),
  helper.accessor("status", {
    header: "Estado",
    cell: ({ getValue }) => <StatusBadge tone={STATUS_TONES[getValue()]} label={getValue()} />,
  }),
  helper.accessor("total", { header: "Total", cell: ({ getValue }) => formatCurrency(getValue()) }),
  helper.accessor("date", { header: "Fecha", cell: ({ getValue }) => formatDate(getValue()) }),
]);
const unsortable = columns.map((column) => ({ ...column, enableSorting: false }));

const orders = makeOrders(8);
const manyOrders = makeOrders(1000);

const meta = {
  title: "Components/DataTable",
  component: DataTable<Order>,
  args: { label: "Pedidos", columns: unsortable, data: orders, getRowId: (row: Order) => row.id },
} satisfies Meta<typeof DataTable<Order>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sortable: Story = { args: { columns } };

function SelectionExample() {
  const [selected, setSelected] = useState<Order[]>([]);
  return (
    <div className="flex flex-col gap-2">
      <DataTable
        label="Pedidos"
        columns={columns}
        data={orders}
        getRowId={(row) => row.id}
        enableRowSelection
        onSelectedRowsChange={setSelected}
      />
      <p className="text-sm text-muted-foreground">
        {selected.length === 1 ? "1 pedido seleccionado" : `${selected.length} pedidos seleccionados`}
      </p>
    </div>
  );
}

export const WithSelection: Story = { render: () => <SelectionExample /> };

export const ColumnVisibility: Story = {
  args: { columns, enableColumnVisibility: true },
};

export const Loading: Story = { args: { loading: true } };

export const Empty: Story = {
  args: {
    data: [],
    empty: <EmptyState message="Sin pedidos para hoy" action={<Button>Nuevo pedido</Button>} />,
  },
};

export const ErrorState: Story = {
  name: "Error",
  args: {
    error: (
      <EmptyState
        message="No pudimos cargar los pedidos. Revisa tu conexión e intenta de nuevo."
        action={<Button variant="ghost">Reintentar</Button>}
      />
    ),
  },
};

export const LongText: Story = {
  args: {
    columns,
    data: orders.map((order, index) => ({
      ...order,
      customer:
        index % 2 === 0
          ? "Secretaría de Movilidad del Municipio de San José de los Campanos, sede principal"
          : order.customer,
      status: index % 3 === 0 ? "Lista para entregar" : order.status,
    })),
  },
};

export const ManyRows: Story = {
  args: { columns, data: manyOrders, onRowClick: () => {} },
};

export const Narrow: Story = {
  args: { columns },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
};
