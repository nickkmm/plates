import { notFound } from "next/navigation";

// Any unknown URL that reaches Next renders the not-found state inside the shell.
export default function UnknownPage() {
  notFound();
}
