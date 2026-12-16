"use client";

import { createContext, useContext } from "react";

/** A provider and a hook that throws outside it; the context itself stays private. */
export function createStrictContext<Value extends object | boolean>(hookName: string, providerName: string) {
  const Context = createContext<Value | null>(null);

  function useStrictContext(): Value {
    const value = useContext(Context);
    if (value === null) throw new Error(`${hookName} must be used inside ${providerName}`);
    return value;
  }

  return [Context.Provider, useStrictContext] as const;
}
