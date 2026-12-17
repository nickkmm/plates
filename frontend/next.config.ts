import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, for the front-end container.
  output: "standalone",
  cacheComponents: true,
  // Old links to a customer's Flask page open the customers screen with that
  // customer's panel; a non-numeric id falls to the not-found page. The old
  // orders list and order URLs copy nginx's orders.conf, so next dev behaves
  // like production (the query string of /records is kept).
  redirects: async () => [
    { source: "/customers/:id(\\d+)", destination: "/customers?customer=:id", permanent: true },
    { source: "/records", destination: "/orders", permanent: true },
    { source: "/records/:id(\\d+)", destination: "/orders?order=:id", permanent: true },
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
