import { SearchIcon } from "lucide-react";
import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";

// Opens the command palette; the shortcut is shown from md up.
export function SearchButton({ keys, onClick }: { keys: string[]; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      aria-keyshortcuts={keys[0] === "⌘" ? "Meta+K" : "Control+K"}
      className="gap-2 px-3 font-medium text-muted-foreground hover:text-foreground md:min-w-56 md:justify-start"
    >
      <SearchIcon aria-hidden="true" />
      <span>Buscar</span>
      <KeyboardHint keys={keys} className="ml-auto hidden md:inline-flex" />
    </Button>
  );
}
