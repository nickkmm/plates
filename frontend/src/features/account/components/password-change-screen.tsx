"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toastSuccess } from "@/components/toast";
import { useChangePassword } from "@/features/account/api/use-change-password";
import { PasswordChangeCard } from "@/features/account/components/password-change-card";
import { PasswordChangeForm } from "@/features/account/components/password-change-form";
import { type PasswordChangeValues, toPasswordChange } from "@/features/account/schemas";
import { AccountFrame } from "@/features/auth";
import { homePath, sessionKeys, useSession } from "@/lib/auth";

// /account/password: only for a user whose password must be changed. After the
// change, a full navigation to their home (/portal or /), so nothing of the
// old session stays in memory.
export function PasswordChangeScreen() {
  return (
    <AccountFrame home="/account/password">
      <PasswordChange />
    </AccountFrame>
  );
}

function PasswordChange() {
  const session = useSession();
  const queryClient = useQueryClient();
  const change = useChangePassword();
  // Set before the request starts, so a second submit sends nothing.
  const submitting = useRef(false);

  function handleSubmit(values: PasswordChangeValues) {
    if (submitting.current || session.status !== "authenticated") return;
    submitting.current = true;
    const home = homePath({ ...session, mustChangePassword: false });
    change.mutate(toPasswordChange(values), {
      onSuccess: async () => {
        toastSuccess("Contraseña cambiada");
        await queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
        window.location.assign(home);
      },
      onError: () => {
        submitting.current = false;
      },
    });
  }

  return (
    <PasswordChangeCard>
      {/* Stays busy after success, while the browser navigates away. */}
      <PasswordChangeForm onSubmit={handleSubmit} pending={change.isPending || change.isSuccess} error={change.error} />
    </PasswordChangeCard>
  );
}
