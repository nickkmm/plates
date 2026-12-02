import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { FilterBar } from "./filter-bar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

function StatusFilter({ label = "Estado" }: { label?: string }) {
  return (
    <Select>
      <SelectTrigger aria-label={label} className="data-[size=default]:h-11">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="pending">Por realizar</SelectItem>
        <SelectItem value="ready">Lista para entregar</SelectItem>
      </SelectContent>
    </Select>
  );
}

function Example({
  initialSearch = "",
  active = false,
  long = false,
}: {
  initialSearch?: string;
  active?: boolean;
  long?: boolean;
}) {
  const [search, setSearch] = useState(initialSearch);
  return (
    <FilterBar
      search={search}
      onSearchChange={setSearch}
      searchLabel={long ? "Buscar por número de placa, número de pedido o nombre del cliente" : "Buscar"}
      hasActiveFilters={active || search !== ""}
      onClear={() => setSearch("")}
    >
      <StatusFilter label={long ? "Estado de producción del pedido" : "Estado"} />
    </FilterBar>
  );
}

const meta = {
  title: "Components/FilterBar",
  component: FilterBar,
  args: { search: "", onSearchChange: () => {}, onClear: () => {} },
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: () => <Example /> };

export const WithActiveFilters: Story = { render: () => <Example initialSearch="ABC123" active /> };

export const LongText: Story = { render: () => <Example long active /> };
