import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { CustomerSummary } from "../schemas";
import { CustomersTable } from "./customers-table";

const NAMES = ["TRANSITO DE PALMIRA", "MOTOS DEL SUR SAS", "JUAN PEREZ", "ANA GOMEZ", "GESTIONES EL VALLE"];
const TYPES = ["TRÁNSITO", "EMPRESA", "CLIENTE", "CLIENTE", "GESTOR"];

function makeCustomers(count: number): CustomerSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `${NAMES[index % NAMES.length]}${index >= NAMES.length ? ` ${index + 1}` : ""}`,
    type: TYPES[index % TYPES.length],
    document_type: index % 2 === 0 ? "NIT" : "CÉDULA",
    document_number: String(900100000 + index * 7919),
    phone: `300${String(1000000 + index).slice(0, 7)}`,
    email: null,
    municipality: index % 3 === 0 ? "PALMIRA" : "CALI",
    parent: index % NAMES.length === 2 ? { id: 2, name: "MOTOS DEL SUR SAS" } : null,
  }));
}

const BLANK: CustomerSummary = {
  id: 999,
  name: "CLIENTE HISTORICO SIN DATOS",
  type: null,
  document_type: null,
  document_number: null,
  phone: null,
  email: null,
  municipality: null,
  parent: null,
};

const meta = {
  title: "Features/Customers/CustomersTable",
  component: CustomersTable,
  args: { customers: makeCustomers(6), onOpen: fn(), onRetry: fn(), onClearFilters: fn() },
} satisfies Meta<typeof CustomersTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyRows: Story = { args: { customers: [BLANK, ...makeCustomers(60)] } };

export const OneRow: Story = { args: { customers: makeCustomers(1) } };

export const Loading: Story = { args: { customers: [], loading: true } };

export const Empty: Story = { args: { customers: [] } };

export const FilteredEmpty: Story = { args: { customers: [], filtered: true } };

export const ErrorState: Story = {
  name: "Error",
  args: {
    customers: [],
    error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
  },
};

export const LongNames: Story = {
  args: {
    customers: makeCustomers(4).map((customer, index) =>
      index % 2 === 0
        ? { ...customer, name: "SECRETARIA DE MOVILIDAD DEL MUNICIPIO DE SAN JOSE DE LOS CAMPANOS SEDE PRINCIPAL" }
        : customer,
    ),
  },
};
