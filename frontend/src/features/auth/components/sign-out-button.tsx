"use client";

import { LogOutIcon } from "lucide-react";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/lib/auth";
import { clearStoredOrderDraft } from "@/lib/order-draft-storage";

const LOGOUT_FAILED = "No pudimos cerrar la sesión. Inténtalo de nuevo.";

// "Cerrar sesión" outside the shell, like the shell's user menu: a full load
// of /login once the API has cleared the cookies; on a failure the user stays.
export function SignOutButton() {
  const logout = useLogout();

  function handleLogout() {
    logout.mutate(undefined, {
      onSuccess: () => {
        clearStoredOrderDraft();
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      },
      onError: () => toastError(LOGOUT_FAILED),
    });
  }

  return (
    <Button variant="ghost" size="sm" loading={logout.isPending || logout.isSuccess} onClick={handleLogout}>
      {!(logout.isPending || logout.isSuccess) && <LogOutIcon aria-hidden="true" />}
      Cerrar sesión
    </Button>
  );
}
