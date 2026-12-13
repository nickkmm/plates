import { FilterBar } from "@/components/filter-bar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CUSTOMER_TYPES } from "@/features/customers/schemas";

const ALL = "__all__";

type CustomerFiltersProps = {
  search: string;
  onSearchChange: (value: string) => void;
  /** A CUSTOMER_TYPES value, or "" for every type. */
  type: string;
  onTypeChange: (type: string) => void;
  onClear: () => void;
};

// The search and the type filter above the customers list.
export function CustomerFilters({ search, onSearchChange, type, onTypeChange, onClear }: CustomerFiltersProps) {
  return (
    <FilterBar
      search={search}
      onSearchChange={onSearchChange}
      searchLabel="Buscar por nombre o documento"
      searchPlaceholder="Buscar por nombre o documento"
      hasActiveFilters={search !== "" || type !== ""}
      onClear={onClear}
    >
      <Select value={type || ALL} onValueChange={(next) => onTypeChange(next === ALL ? "" : next)}>
        <SelectTrigger aria-label="Tipo de cliente" className="w-full data-[size=default]:h-11 sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos</SelectItem>
          {CUSTOMER_TYPES.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterBar>
  );
}
