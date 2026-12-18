import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/orders/duplicates/loading";
import { DuplicatesScreen } from "@/features/duplicates";

export const metadata: Metadata = {
  title: "Posibles duplicados",
};

// The review reads its open plate from the URL on the client, so it renders
// inside Suspense.
export default function DuplicatesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DuplicatesScreen />
    </Suspense>
  );
}
