import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(portal)/portal/sent/loading";
import { SentPedidosScreen } from "@/features/portal";

export const metadata: Metadata = {
  title: "Enviados",
};

export default function SentPedidosPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SentPedidosScreen />
    </Suspense>
  );
}
