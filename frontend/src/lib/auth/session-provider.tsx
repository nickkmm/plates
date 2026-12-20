"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useMemo } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { sessionKeys } from "@/lib/auth/session-keys";

export type MeUser = components["schemas"]["MeUser"];
export type MeCustomer = components["schemas"]["MeCustomer"];
type MeResponse = components["schemas"]["MeResponse"];

export type Session =
  | { status: "loading" | "unauthenticated"; user: null; permissions: ReadonlySet<string> }
  | {
      status: "authenticated";
      user: MeUser;
      permissions: ReadonlySet<string>;
      /** The password must be changed before anything else (/account/password). */
      mustChangePassword: boolean;
      /** Set exactly for a portal user: the customer they act for. */
      customer: MeCustomer | null;
    }
  | { status: "error"; user: null; permissions: ReadonlySet<string>; error: ApiError };

export type SessionStatus = Session["status"];

const NO_PERMISSIONS: ReadonlySet<string> = new Set();

// Not exported: read it through useSession, usePermission or <Can>.
const SessionContext = createContext<Session | null>(null);

// A 4xx won't change by asking again, and a 401 was already through the
// refresh middleware; only network and server errors are retried.
function retryMe(failureCount: number, error: ApiError): boolean {
  if (error.status >= 400 && error.status < 500) return false;
  return failureCount < 3;
}

// The signed-in user and their permissions, from GET /api/auth/me.
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { data, error } = useQuery<MeResponse, ApiError>({
    queryKey: sessionKeys.me(),
    queryFn: async ({ signal }) => unwrap(await api.GET("/api/auth/me", { signal })),
    retry: retryMe,
  });

  const value = useMemo<Session>(() => {
    if (data) {
      return {
        status: "authenticated",
        user: data.user,
        permissions: new Set(data.permissions),
        mustChangePassword: data.must_change_password,
        customer: data.customer,
      };
    }
    if (error) {
      if (error.status === 401) {
        return { status: "unauthenticated", user: null, permissions: NO_PERMISSIONS };
      }
      return { status: "error", user: null, permissions: NO_PERMISSIONS, error };
    }
    return { status: "loading", user: null, permissions: NO_PERMISSIONS };
  }, [data, error]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside <SessionProvider>.");
  return session;
}
