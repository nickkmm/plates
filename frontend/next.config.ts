import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server in .next/standalone, for the front-end container.
  output: "standalone",
  cacheComponents: true,
  // Old links to a customer's Flask page open the customers screen with that
  // customer's panel; a non-numeric id falls to the not-found page. The old
  // orders list and order URLs copy nginx's orders.conf, and the old point of
  // sale pages its pos.conf, so next dev behaves like production (the query
  // strings of /records and /ingest are kept).
  redirects: async () => [
    { source: "/customers/:id(\\d+)", destination: "/customers?customer=:id", permanent: true },
    { source: "/records", destination: "/orders", permanent: true },
    { source: "/records/:id(\\d+)", destination: "/orders?order=:id", permanent: true },
    { source: "/ingest", destination: "/orders/new", permanent: true },
    { source: "/ingest/pdf", destination: "/orders/new", permanent: true },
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
