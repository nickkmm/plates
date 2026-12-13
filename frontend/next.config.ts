import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, for the front-end container.
  output: "standalone",
  cacheComponents: true,
  // Old links to a customer's Flask page open the customers screen with that
  // customer's panel; a non-numeric id falls to the not-found page.
  redirects: async () => [
    { source: "/customers/:id(\\d+)", destination: "/customers?customer=:id", permanent: true },
  ],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
