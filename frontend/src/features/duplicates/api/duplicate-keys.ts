// Query keys for the duplicates review (docs/FRONTEND.md, "Rules", 6).
export const duplicateKeys = {
  all: ["duplicates"] as const,
  list: () => [...duplicateKeys.all, "list"] as const,
};
