import { useEffect, useState } from "react";

// A text filter's value (the search, the customer), committed to the URL `delay` ms after the last
// keystroke. A change that didn't come from typing (clear, back button)
// replaces the text; the echo of our own commit doesn't, so keys typed while
// it lands are kept.
export function useDebouncedText(value: string, onCommit: (text: string) => void, delay = 300) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  const [committed, setCommitted] = useState(value);

  if (value !== synced) {
    setSynced(value);
    if (value !== committed) {
      setCommitted(value);
      setText(value);
    }
  }

  useEffect(() => {
    if (text === committed) return;
    const timer = setTimeout(() => {
      setCommitted(text);
      onCommit(text);
    }, delay);
    return () => clearTimeout(timer);
  }, [text, committed, delay, onCommit]);

  return [text, setText] as const;
}
