"use client";

import { ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useDebouncedSearch } from "./use-debounced-search";

type ComboboxProps<Option> = {
  /** Returns the options for what was typed; called after `debounceMs` of quiet. */
  search: (query: string) => Promise<Option[]>;
  getOptionLabel: (option: Option) => string;
  /** A unique key per option. */
  getOptionValue: (option: Option) => string;
  value: Option | null;
  onChange: (option: Option) => void;
  /** The field's visible label and accessible name. */
  label: string;
  placeholder?: string;
  searchPlaceholder?: string;
  debounceMs?: number;
  /** With `onCreate`, adds an item that creates what was typed. */
  createLabel?: (query: string) => string;
  onCreate?: (query: string) => void;
  loadingText?: string;
  emptyText?: string;
  disabled?: boolean;
  defaultOpen?: boolean;
};

// Pick one option from a search the screen runs (against the API, usually).
// The list opens under the field, arrows move, Enter picks and Esc closes.
export function Combobox<Option>({
  search,
  getOptionLabel,
  getOptionValue,
  value,
  onChange,
  label,
  placeholder = "Elegir",
  searchPlaceholder = "Buscar",
  debounceMs = 300,
  createLabel,
  onCreate,
  loadingText = "Buscando…",
  emptyText = "Sin resultados",
  disabled = false,
  defaultOpen = false,
}: ComboboxProps<Option>) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const { loading, options } = useDebouncedSearch(search, query, open, debounceMs);
  const canCreate = Boolean(createLabel && onCreate && query.trim() && !loading);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <PopoverTrigger
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          disabled={disabled}
          className="flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm text-foreground outline-none focus-visible:border-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-50"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value ? getOptionLabel(value) : placeholder}
          </span>
          <ChevronsUpDownIcon aria-hidden="true" className="size-4 shrink-0 opacity-50" />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label={label}
          className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        >
          <Command shouldFilter={false} label={label}>
            <CommandInput value={query} onValueChange={setQuery} placeholder={searchPlaceholder} />
            {loading && (
              <p role="status" className="py-6 text-center text-sm text-muted-foreground">
                {loadingText}
              </p>
            )}
            <CommandList label={label} hidden={loading}>
              <CommandEmpty>{emptyText}</CommandEmpty>
              {options.map((option) => (
                <CommandItem
                  key={getOptionValue(option)}
                  value={getOptionValue(option)}
                  onSelect={() => {
                    onChange(option);
                    close();
                  }}
                >
                  {getOptionLabel(option)}
                </CommandItem>
              ))}
              {canCreate && (
                <CommandItem
                  value={`${id}-create`}
                  onSelect={() => {
                    onCreate?.(query.trim());
                    close();
                  }}
                >
                  <PlusIcon aria-hidden="true" />
                  {createLabel?.(query.trim())}
                </CommandItem>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
