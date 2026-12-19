import Link from "next/link";
import type { ComponentProps } from "react";
import { isFullPageHref } from "@/features/shell/nav";

// A link whose href is data (an API answer) or another feature's URL: a plain
// <a>, so a full page load, for a URL outside the app's screens (an /api
// download), and the Next router for the rest. nav.ts decides which.
export function AppLink({ href, ...props }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  return isFullPageHref(href) ? <a href={href} {...props} /> : <Link href={href} {...props} />;
}
