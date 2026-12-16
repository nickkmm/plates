import Link from "next/link";
import type { ComponentProps } from "react";
import { isLegacyHref } from "@/features/shell/nav";

// A link to a screen of the app whose href is data (an API answer) or another
// feature's URL: a plain <a>, so a full page load, for a Flask page, and the
// Next router for the rest. nav.ts decides which.
export function AppLink({ href, ...props }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  return isLegacyHref(href) ? <a href={href} {...props} /> : <Link href={href} {...props} />;
}
