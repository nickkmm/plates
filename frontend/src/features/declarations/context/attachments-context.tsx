"use client";

import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { type Attachments, type AttachmentStore, createAttachmentStore } from "@/features/declarations/attachments";

const StoreContext = createContext<AttachmentStore | null>(null);

// The photos, the terms and the signature of the public form, kept across its
// steps. The store outlives a render because a photo is prepared in the
// background while the customer goes on.
export function AttachmentsProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createAttachmentStore);
  useEffect(() => () => store.clear(), [store]);

  return <StoreContext value={store}>{children}</StoreContext>;
}

/** The actions, and the state to read inside an event: it never renders again. */
export function useAttachmentActions(): AttachmentStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useAttachmentActions must be used inside AttachmentsProvider");
  return store;
}

export function useAttachments(): Attachments {
  const store = useAttachmentActions();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}
