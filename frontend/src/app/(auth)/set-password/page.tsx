import type { Metadata } from "next";
import { LinkPasswordScreen } from "@/features/account";

export const metadata: Metadata = {
  title: "Crea tu contraseña",
};

export default function SetPasswordPage() {
  return <LinkPasswordScreen />;
}
