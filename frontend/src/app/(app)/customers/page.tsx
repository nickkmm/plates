import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/customers/loading";
import { CustomersScreen } from "@/features/customers";

export const metadata: Metadata = {
  title: "Clientes",
};

// The screen reads its filters and open customer from the URL on the client,
// so it renders inside Suspense.
export default function CustomersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CustomersScreen />
    </Suspense>
  );
}
