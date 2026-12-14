// Query keys for the users screen (docs/FRONTEND.md, "Rules", 6). The roles
// sit outside lists(), so a saved user never refetches them.
export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  details: () => [...userKeys.all, "detail"] as const,
  detail: (id: number) => [...userKeys.details(), id] as const,
  roles: () => [...userKeys.all, "roles"] as const,
};
