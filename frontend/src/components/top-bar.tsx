import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

type TopBarProps = {
  /** The drawer's menu button, below lg. */
  menu?: ReactNode;
  search?: ReactNode;
  userMenu?: ReactNode;
  homeHref?: string;
};

// The dark INGSE bar over every signed-in page, in both themes (its colors
// come from top-bar-scheme in globals.css). The yellow rule under it is the
// shell's one brand accent, like a road marking.
export function TopBar({ menu, search, userMenu, homeHref = "/" }: TopBarProps) {
  return (
    <header className="top-bar-scheme sticky top-0 z-40 flex h-14 shrink-0 items-center gap-1 border-b-2 border-b-brand-yellow px-2 sm:gap-2 sm:px-4">
      {menu}
      <Link
        href={homeHref}
        className="flex min-h-11 items-center gap-2 rounded-md px-1 focus-visible:outline-3 focus-visible:outline-ring"
      >
        <Image src="/logo_ingse.png" alt="INGSE" width={114} height={143} priority className="h-9 w-auto" />
        <span className="hidden text-base font-semibold sm:inline">Placas</span>
      </Link>
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        {search}
        <ThemeToggle />
        {userMenu}
      </div>
    </header>
  );
}
