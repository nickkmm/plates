import type { Metadata } from "next";
import { PasswordChangeScreen } from "@/features/account";

export const metadata: Metadata = {
  title: "Cambia tu contraseña",
};

export default function AccountPasswordPage() {
  return <PasswordChangeScreen />;
}
