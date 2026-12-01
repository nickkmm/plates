import { useState } from "react";

// State a screen may own (passing `value`, e.g. bound to the URL) or leave to
// the component. `onChange` is called in both cases.
export function useControllableState<T>(
  value: T | undefined,
  onChange: ((next: T) => void) | undefined,
  initial: T,
) {
  const [internal, setInternal] = useState(initial);
  const controlled = value !== undefined;

  const set = (next: T) => {
    if (!controlled) setInternal(next);
    onChange?.(next);
  };

  return [controlled ? value : internal, set] as const;
}
