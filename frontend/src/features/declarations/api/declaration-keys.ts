// Query keys of the declarations feature (docs/FRONTEND.md, "Rules", 6).
export const declarationKeys = {
  all: ["declarations"] as const,
  publicForm: () => [...declarationKeys.all, "public-form"] as const,
};
