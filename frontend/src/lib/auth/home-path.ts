import type { Session } from "@/lib/auth/session-provider";

export type HomePath = "/account/password" | "/portal" | "/";

type SignedIn = Pick<Extract<Session, { status: "authenticated" }>, "mustChangePassword" | "customer">;

// Where a signed-in user belongs: the forced password change first, then the
// customer portal for a portal user, and the staff screens for everyone else.
export function homePath({ mustChangePassword, customer }: SignedIn): HomePath {
  if (mustChangePassword) return "/account/password";
  return customer ? "/portal" : "/";
}
