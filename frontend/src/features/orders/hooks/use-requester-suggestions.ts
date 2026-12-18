import { useEffect, useState } from "react";
import { useCustomerSearch } from "@/features/orders/api/use-customer-search";
import { useDebouncedValue } from "@/features/orders/hooks/use-debounced-value";

const NONE: string[] = [];

/** The names of the customers matching `text` (2 characters or more), after a pause in typing. */
export function useRequesterSuggestions(text: string): string[] {
  const search = useCustomerSearch();
  const query = useDebouncedValue(text.trim(), 300);
  const [found, setFound] = useState<{ query: string; names: string[] }>({ query: "", names: NONE });

  useEffect(() => {
    if (query.length < 2) return;
    let current = true;
    // A failed search only means no suggestions: any name can still be typed.
    search(query).then(
      (items) => current && setFound({ query, names: items.map((item) => item.name) }),
      () => current && setFound({ query, names: NONE }),
    );
    return () => {
      current = false;
    };
  }, [query, search]);

  return query.length >= 2 && found.query === query ? found.names : NONE;
}
