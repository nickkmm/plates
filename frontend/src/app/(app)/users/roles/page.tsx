import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/users/roles/loading";
import { RolesScreen } from "@/features/roles";

export const metadata: Metadata = {
  title: "Roles y permisos",
};

// The screen reads its open panel from the URL on the client, so it renders
// inside Suspense.
export default function RolesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RolesScreen />
    </Suspense>
  );
}
