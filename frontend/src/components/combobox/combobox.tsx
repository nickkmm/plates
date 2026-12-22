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
import { fieldTriggerClass } from "@/components/field-trigger";
import { describedByOf, FormField } from "@/components/form-field";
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
  /** Shown instead of the list when the search fails; creating is then off. */
  errorText?: string;
  /** The button's id, so a screen can focus the field from outside. */
  id?: string;
  /** The field's own error, under it. */
  error?: string;
  hint?: string;
  /** A warning under it that blocks nothing; the error takes its place. */
  notice?: string;
  required?: boolean;
  /** Focus left the field with its list closed. */
  onBlur?: () => void;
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
  errorText,
  id: givenId,
  error,
  hint,
  notice,
  required = false,
  onBlur,
  disabled = false,
  defaultOpen = false,
}: ComboboxProps<Option>) {
  const ownId = useId();
  const id = givenId ?? ownId;
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const { loading, options, failed } = useDebouncedSearch(search, query, open, debounceMs);
  const searchError = failed ? errorText : undefined;
  const canCreate = Boolean(createLabel && onCreate && query.trim() && !loading && !searchError);

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <FormField id={id} label={label} error={error} hint={hint} notice={notice} required={required}>
      <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <PopoverTrigger
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByOf(id, error, hint, notice)}
          aria-required={required || undefined}
          disabled={disabled}
          onBlur={() => {
            if (!open) onBlur?.();
          }}
          className={fieldTriggerClass}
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
            {searchError && (
              <p role="alert" className="px-3 py-6 text-center text-sm text-danger">
                {searchError}
              </p>
            )}
            <CommandList label={label} hidden={loading || Boolean(searchError)}>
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
    </FormField>
  );
}
