import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { ManagedUser } from "../schemas";
import { UsersTable } from "./users-table";

const LABELS = new Map([
  ["admin", "Administrador"],
  ["point_of_sale", "Punto de venta"],
  ["production", "Producción"],
]);
const NAMES = ["admin", "cajero.centro", "produccion.planta", "cajero.norte", "supervisor"];
const ROLE_SETS = [["admin"], ["point_of_sale"], ["production"], ["point_of_sale", "production"], []];

function makeUsers(count: number): ManagedUser[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    username: `${NAMES[index % NAMES.length]}${index >= NAMES.length ? `.${index + 1}` : ""}`,
    roles: ROLE_SETS[index % ROLE_SETS.length],
    active: index % 4 !== 3,
    created_at: index === 0 ? null : new Date(Date.UTC(2026, 0, 1 + index * 3, 15)).toISOString(),
  }));
}

const meta = {
  title: "Features/Users/UsersTable",
  component: UsersTable,
  args: { users: makeUsers(5), roleLabels: LABELS, onOpen: fn(), onRetry: fn(), onClearFilters: fn(), onCreate: fn() },
} satisfies Meta<typeof UsersTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyRows: Story = { args: { users: makeUsers(40) } };

export const OneRow: Story = { args: { users: makeUsers(1) } };

export const Loading: Story = { args: { users: [], loading: true } };

export const Empty: Story = { args: { users: [] } };

export const FilteredEmpty: Story = { args: { users: [], filtered: true } };

export const ErrorState: Story = {
  name: "Error",
  args: { users: [], error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

export const LongUsername: Story = {
  args: {
    users: makeUsers(3).map((user, index) =>
      index === 1 ? { ...user, username: "encargado.despachos.y.entregas.sede.principal.palmira_2026" } : user,
    ),
  },
};
