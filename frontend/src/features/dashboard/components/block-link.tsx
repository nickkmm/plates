import { AppLink } from "@/features/shell";

/** A text link of a block or a tile to the screen behind it. */
export function BlockLink({ href, children }: { href: string; children: string }) {
  return (
    <AppLink
      href={href}
      className="inline-flex min-h-11 items-center rounded-sm text-sm font-semibold underline underline-offset-4 outline-none focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-ring"
    >
      {children}
    </AppLink>
  );
}
