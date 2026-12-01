import { cn } from "cn";

// A keyboard shortcut, one <kbd> per key: "Ctrl+K" or ["Ctrl", "Enter"].
// Colors come from the surrounding text, so it reads inside a Tooltip too.
export function KeyboardHint({ keys, className }: { keys: string | string[]; className?: string }) {
  const list = Array.isArray(keys) ? keys : keys.split("+");

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {list.map((key, index) => (
        <kbd
          key={index}
          className="inline-flex min-w-5 items-center justify-center rounded border border-current/40 px-1 font-mono text-xs leading-5"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}
