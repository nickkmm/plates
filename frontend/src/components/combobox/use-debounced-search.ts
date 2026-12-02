import { useEffect, useEffectEvent, useState } from "react";

// Runs `search` once the query has been still for `debounceMs`, while
// `enabled`. A response to an older query is dropped, so a slow answer never
// replaces a newer one. `loading` stays true until the current query answers.
export function useDebouncedSearch<Option>(
  search: (query: string) => Promise<Option[]>,
  query: string,
  enabled: boolean,
  debounceMs: number,
) {
  const [result, setResult] = useState<{ query: string; options: Option[] } | null>(null);
  const runSearch = useEffectEvent((text: string) => search(text));

  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    const timer = setTimeout(() => {
      runSearch(query).then(
        (options) => {
          if (!stale) setResult({ query, options });
        },
        () => {
          if (!stale) setResult({ query, options: [] });
        },
      );
    }, debounceMs);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [enabled, query, debounceMs]);

  const loading = enabled && result?.query !== query;
  return { loading, options: loading ? [] : (result?.options ?? []) };
}
