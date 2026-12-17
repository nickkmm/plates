import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(app)/declarations/loading";
import { DeclarationsScreen } from "@/features/declarations";
import { StatusMessage } from "@/features/shell";

export const metadata: Metadata = {
  title: "Declaraciones",
};

// The review reads its stage, filters and open declaration from the URL on
// the client, so it renders inside Suspense.
export default function DeclarationsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DeclarationsScreen
        noPermission={
          <StatusMessage
            title="Sin permiso para esta pantalla"
            message="Tu usuario no puede revisar declaraciones. Pide a un administrador que te dé acceso."
          />
        }
      />
    </Suspense>
  );
}
