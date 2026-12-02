import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/(auth)/login/loading";
import { LoginScreen } from "@/features/auth";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

// The screen reads ?next= on the client, so it renders inside Suspense.
export default function LoginPage() {
  return (
    <Suspense fallback={<Loading />}>
      <LoginScreen />
    </Suspense>
  );
}
