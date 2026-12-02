"use client";

import { createContext, useContext, useMemo, useState, type Dispatch, type SetStateAction } from "react";

// The palette's open state, provided app-wide (docs/FRONTEND.md, Rule 10).
// The setter has its own context, so the components that only open the
// palette (the search button, the shortcut) don't re-render when it opens.
// The key listener and the dialog live in the shell, so /login has neither.
const OpenContext = createContext<boolean | null>(null);
const SetOpenContext = createContext<Dispatch<SetStateAction<boolean>> | null>(null);

export function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <SetOpenContext.Provider value={setOpen}>
      <OpenContext.Provider value={open}>{children}</OpenContext.Provider>
    </SetOpenContext.Provider>
  );
}

function useSetOpen() {
  const setOpen = useContext(SetOpenContext);
  if (!setOpen) throw new Error("useCommandPalette must be used inside <CommandPaletteProvider>.");
  return setOpen;
}

/** Only the setter: for components that open or toggle the palette. */
export function useSetCommandPaletteOpen(): Dispatch<SetStateAction<boolean>> {
  return useSetOpen();
}

export function useCommandPalette(): { open: boolean; setOpen: Dispatch<SetStateAction<boolean>> } {
  const setOpen = useSetOpen();
  const open = useContext(OpenContext);
  if (open === null) throw new Error("useCommandPalette must be used inside <CommandPaletteProvider>.");
  return useMemo(() => ({ open, setOpen }), [open, setOpen]);
}
