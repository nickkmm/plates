"use client";

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useCallback, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useRoles } from "@/features/users/api/use-roles";
import { useUsers } from "@/features/users/api/use-users";
import { CreateUserPanel } from "@/features/users/components/create-user-panel";
import { UserFilters } from "@/features/users/components/user-filters";
import { UserPanel } from "@/features/users/components/user-panel";
import { UsersTable } from "@/features/users/components/users-table";
import { useDebouncedSearch } from "@/features/users/hooks/use-debounced-search";
import { filterUsers } from "@/features/users/schemas";

const URL_STATE = {
  q: parseAsString.withDefault(""),
  role: parseAsString.withDefault(""),
  active: parseAsStringLiteral(["true", "false"] as const),
  user: parseAsString,
};

/** ?user=: "new" for the create panel, a numeric id for a user, anything else is no panel. */
function panelOf(user: string | null): "new" | number | null {
  if (user === "new") return "new";
  return user !== null && /^\d+$/.test(user) ? Number(user) : null;
}

// /users: the search (?q=), the Rol (?role=) and Estado (?active=) filters
// and the open panel (?user=) live in the URL, so a reload or a shared link
// restores them. The API takes no filters: they apply on the client.
export function UsersView() {
  const [{ q, role, active, user }, setParams] = useQueryStates(URL_STATE);
  const commitSearch = useCallback((text: string) => void setParams({ q: text.trim() || null }), [setParams]);
  const [search, setSearch] = useDebouncedSearch(q, commitSearch);
  const users = useUsers();
  const roles = useRoles();
  const roleLabels = useMemo(() => new Map((roles.data ?? []).map((r) => [r.name, r.label])), [roles.data]);
  const shown = useMemo(() => filterUsers(users.data ?? [], { q, role, active }), [users.data, q, role, active]);

  // The last opened panel stays mounted while it closes.
  const panel = panelOf(user);
  const [shownPanel, setShownPanel] = useState(panel);
  if (panel !== null && panel !== shownPanel) setShownPanel(panel);

  const openCreate = () => void setParams({ user: "new" });
  const closePanel = () => void setParams({ user: null });
  const clearFilters = () => {
    setSearch("");
    void setParams({ q: null, role: null, active: null });
  };
  const loadError = users.error ?? roles.error;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Usuarios"
        description="Un usuario no se borra: se desactiva."
        actions={
          <>
            <Button variant="ghost" asChild>
              {/* The roles screen is Flask: a full page load, never next/link. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/usuarios/roles">Roles y permisos</a>
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Nuevo usuario
            </Button>
          </>
        }
      />
      <UserFilters
        search={search}
        onSearchChange={setSearch}
        roles={roles.data ?? []}
        role={role}
        onRoleChange={(next) => void setParams({ role: next || null })}
        active={active}
        onActiveChange={(next) => void setParams({ active: next })}
        onClear={clearFilters}
      />
      <UsersTable
        users={shown}
        roleLabels={roleLabels}
        loading={users.isPending || roles.isPending}
        error={loadError?.message ?? null}
        onRetry={() => {
          if (users.error) void users.refetch();
          if (roles.error) void roles.refetch();
        }}
        filtered={q !== "" || role !== "" || active !== null}
        onClearFilters={clearFilters}
        onCreate={openCreate}
        onOpen={(row) => void setParams({ user: String(row.id) })}
      />
      {shownPanel === "new" && <CreateUserPanel open={panel === "new"} onClose={closePanel} />}
      {typeof shownPanel === "number" && (
        <UserPanel key={shownPanel} userId={shownPanel} open={panel === shownPanel} onClose={closePanel} />
      )}
    </div>
  );
}
