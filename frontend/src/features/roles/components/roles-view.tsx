"use client";

import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useRoleList } from "@/features/roles/api/use-role-list";
import { CreateRolePanel } from "@/features/roles/components/create-role-panel";
import { RolePanel } from "@/features/roles/components/role-panel";
import { RolesTable } from "@/features/roles/components/roles-table";

/** ?role=: "new" for the create panel, any other non-empty value is a role name, empty is no panel. */
function panelOf(role: string | null): string | null {
  return role ? role : null;
}

// /users/roles: the open panel (?role=) lives in the URL, so a reload or a
// shared link restores it.
export function RolesView() {
  const [role, setRole] = useQueryState("role", parseAsString);
  const roles = useRoleList();

  // The last opened panel stays mounted while it closes.
  const panel = panelOf(role);
  const [shownPanel, setShownPanel] = useState(panel);
  if (panel !== null && panel !== shownPanel) setShownPanel(panel);

  const openCreate = () => void setRole("new");
  const closePanel = () => void setRole(null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Roles y permisos"
        description="Un usuario tiene los permisos de todos sus roles."
        actions={
          <>
            <Button variant="ghost" asChild>
              <Link href="/users">Usuarios</Link>
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Nuevo rol
            </Button>
          </>
        }
      />
      <RolesTable
        roles={roles.data ?? []}
        loading={roles.isPending}
        error={roles.error?.message ?? null}
        onRetry={() => void roles.refetch()}
        onCreate={openCreate}
        onOpen={(row) => void setRole(row.name)}
      />
      {shownPanel === "new" && <CreateRolePanel open={panel === "new"} onClose={closePanel} />}
      {shownPanel !== null && shownPanel !== "new" && (
        <RolePanel key={shownPanel} name={shownPanel} open={panel === shownPanel} onClose={closePanel} />
      )}
    </div>
  );
}
