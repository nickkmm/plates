import { FilterBar } from "@/components/filter-bar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Role } from "@/features/users/schemas";

const ALL = "__all__";

type UserFiltersProps = {
  search: string;
  onSearchChange: (value: string) => void;
  roles: readonly Role[];
  /** An internal role name, or "" for every role. */
  role: string;
  onRoleChange: (role: string) => void;
  /** "true", "false", or null for every state. */
  active: "true" | "false" | null;
  onActiveChange: (active: "true" | "false" | null) => void;
  onClear: () => void;
};

// The search and the Rol and Estado filters above the users list.
export function UserFilters({
  search,
  onSearchChange,
  roles,
  role,
  onRoleChange,
  active,
  onActiveChange,
  onClear,
}: UserFiltersProps) {
  return (
    <FilterBar
      search={search}
      onSearchChange={onSearchChange}
      searchLabel="Buscar usuario"
      searchPlaceholder="Buscar usuario"
      hasActiveFilters={search !== "" || role !== "" || active !== null}
      onClear={onClear}
    >
      <Select value={role || ALL} onValueChange={(next) => onRoleChange(next === ALL ? "" : next)}>
        <SelectTrigger aria-label="Rol" className="w-full data-[size=default]:h-11 sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos los roles</SelectItem>
          {roles.map((option) => (
            <SelectItem key={option.name} value={option.name}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={active ?? ALL}
        onValueChange={(next) => onActiveChange(next === "true" || next === "false" ? next : null)}
      >
        <SelectTrigger aria-label="Estado" className="w-full data-[size=default]:h-11 sm:w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos</SelectItem>
          <SelectItem value="true">Activo</SelectItem>
          <SelectItem value="false">Inactivo</SelectItem>
        </SelectContent>
      </Select>
    </FilterBar>
  );
}
