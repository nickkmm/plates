import type { Metadata } from "next";
import { DeclarationScreen } from "@/features/declarations";

export const metadata: Metadata = {
  title: "Declaración juramentada",
};

export default function DeclarationPage() {
  return <DeclarationScreen />;
}
