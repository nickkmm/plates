import type { Metadata } from "next";
import { PasswordResetScreen } from "@/features/account";

export const metadata: Metadata = {
  title: "Recupera tu contraseña",
};

export default function PasswordResetPage() {
  return <PasswordResetScreen />;
}
