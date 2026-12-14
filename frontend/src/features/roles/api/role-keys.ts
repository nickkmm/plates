// Query keys for the roles screen (docs/FRONTEND.md, "Rules", 6). The /users
// screen caches its own copy of the list under userKeys.roles(): every write
// here invalidates both.
export const roleKeys = {
  all: ["roles"] as const,
  lists: () => [...roleKeys.all, "list"] as const,
  details: () => [...roleKeys.all, "detail"] as const,
  detail: (name: string) => [...roleKeys.details(), name] as const,
  permissions: () => [...roleKeys.all, "permissions"] as const,
};
