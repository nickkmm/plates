import Link from "next/link";
import type { ReactNode } from "react";

type TextLinkProps = { href: string; linked: boolean; children: ReactNode };

export function TextLink({ href, linked, children }: TextLinkProps) {
  if (!linked) return children;
  return (
    <Link
      href={href}
      className="rounded-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </Link>
  );
}
