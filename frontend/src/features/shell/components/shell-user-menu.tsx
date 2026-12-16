"use client";

import { toastError } from "@/components/toast";
import { useLogout } from "@/features/shell/api/use-logout";
import { UserMenu } from "@/features/shell/components/user-menu";
import { clearStoredOrderDraft } from "@/lib/order-draft-storage";

const LOGOUT_FAILED = "No pudimos cerrar la sesión. Inténtalo de nuevo.";

// "Cerrar sesión": a full navigation to /login once the API has cleared the
// cookies, without the point of sale's draft, which holds personal data. On a
// failure the user stays on the page, still signed in, and keeps the draft.
export function ShellUserMenu({ username }: { username: string }) {
  const logout = useLogout();

  function handleLogout() {
    logout.mutate(undefined, {
      onSuccess: () => {
        clearStoredOrderDraft();
        // A full load, so no state of the signed-in user survives in this tab.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      },
      onError: () => toastError(LOGOUT_FAILED),
    });
  }

  return <UserMenu username={username} onLogout={handleLogout} pending={logout.isPending || logout.isSuccess} />;
}
