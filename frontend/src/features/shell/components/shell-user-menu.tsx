"use client";

import { toastError } from "@/components/toast";
import { useLogout } from "@/features/shell/api/use-logout";
import { UserMenu } from "@/features/shell/components/user-menu";

const LOGOUT_FAILED = "No pudimos cerrar la sesión. Inténtalo de nuevo.";

// "Cerrar sesión": a full navigation to /login once the API has cleared the
// cookies. On a failure the user stays on the page, still signed in.
export function ShellUserMenu({ username }: { username: string }) {
  const logout = useLogout();

  function handleLogout() {
    logout.mutate(undefined, {
      // A full load, so no state of the signed-in user survives in this tab.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      onSuccess: () => window.location.assign("/login"),
      onError: () => toastError(LOGOUT_FAILED),
    });
  }

  return <UserMenu username={username} onLogout={handleLogout} pending={logout.isPending || logout.isSuccess} />;
}
