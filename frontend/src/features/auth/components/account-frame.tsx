"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { BrandFrame } from "@/features/auth/components/brand-frame";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { type HomePath, sessionKeys, useHomeGuard, useSession } from "@/lib/auth";

// The brand frame of a page that only one kind of user may open (`home`):
// a skeleton while the session loads or while useHomeGuard sends anyone else
// to their own home, then the page with Cerrar sesión. An anonymous visitor is
// sent to /login by the API client's refresh flow.
export function AccountFrame({ home, children }: { home: HomePath; children: ReactNode }) {
  const session = useSession();
  const allowed = useHomeGuard(home);
  const queryClient = useQueryClient();

  let body = children;
  if (session.status === "error") {
    body = (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-2xl leading-tight font-semibold">No pudimos cargar tu sesión.</h1>
        <p className="text-sm leading-normal text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
        <Button variant="primary" onClick={() => queryClient.refetchQueries({ queryKey: sessionKeys.me() })}>
          Reintentar
        </Button>
      </div>
    );
  } else if (!allowed) {
    body = <SkeletonBlock />;
  }

  return <BrandFrame action={allowed && <SignOutButton />}>{body}</BrandFrame>;
}
