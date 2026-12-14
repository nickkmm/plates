import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/users/loading";
import { UsersScreen } from "@/features/users";

export const metadata: Metadata = {
  title: "Usuarios",
};

// The screen reads its filters and open panel from the URL on the client,
// so it renders inside Suspense.
export default function UsersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <UsersScreen />
    </Suspense>
  );
}
