"use client";

import { DuplicatesNoPermission } from "@/features/duplicates/components/duplicates-no-permission";
import { DuplicatesView } from "@/features/duplicates/components/duplicates-view";
import { usePermission } from "@/lib/auth";

// The review is for duplicates.review; the API enforces it again. The shell
// renders pages only once the session is known.
export function DuplicatesScreen() {
  const allowed = usePermission("duplicates.review");
  return allowed ? <DuplicatesView /> : <DuplicatesNoPermission />;
}
