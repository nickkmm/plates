"use client";

import { type ComponentProps, type KeyboardEvent, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { foldText } from "@/lib/format";
import { cn } from "@/lib/utils";

type SuggestInputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
  /** Every suggestion, best first; the ones containing what was typed are listed. */
  suggestions: readonly string[];
  /** The list's accessible name. */
  listLabel: string;
  maxItems?: number;
};

function matchingSuggestions(suggestions: readonly string[], value: string): string[] {
  if (suggestions.includes(value)) return [];
  const typed = foldText(value);
  const matches = suggestions.filter((item) => foldText(item).includes(typed));
  const sameText = matches.filter((item) => foldText(item) === typed);
  return [...sameText, ...matches.filter((item) => foldText(item) !== typed)];
}

// A text field that suggests but never forces a value (a Combobox only lets
// one be chosen). The list opens while typing, with ArrowDown or on a click;
// arrows move, Enter picks the active one and Esc closes. While an option is
// active Enter only picks: the event is marked as handled.
export function SuggestInput({
  value,
  onChange,
  suggestions,
  listLabel,
  maxItems = 8,
  className,
  onBlur,
  onKeyDown,
  ...props
}: SuggestInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = matchingSuggestions(suggestions, value).slice(0, maxItems);
  const expanded = open && matches.length > 0;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function pick(item: string) {
    onChange(item);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (expanded) setActive((active + step + matches.length) % matches.length);
      else setOpen(true);
    } else if (event.key === "Enter" && expanded && active >= 0 && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      pick(matches[active]);
    } else if (event.key === "Escape" && expanded) {
      event.preventDefault();
      close();
    }
    onKeyDown?.(event);
  }

  return (
    <div className="relative">
      <Input
        {...props}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          close();
          onBlur?.(event);
        }}
        className={cn("h-11", className)}
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          aria-label={listLabel}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-md"
        >
          {matches.map((item, index) => (
            <li
              key={item}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps the focus in the field, so the click lands before the blur.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
              className={cn("flex min-h-11 items-center rounded-sm px-2 hover:bg-muted", index === active && "bg-muted")}
            >
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
