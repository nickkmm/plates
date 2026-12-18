import type { NextConfig } from "next";

// The public form can't be framed by another site, and its URL is not sent to one.
const PUBLIC_FORM_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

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
    { source: "/records/:id(\\d+)/edit", destination: "/orders?order=:id", permanent: true },
    { source: "/records/search-pdf", destination: "/orders?lookup=1", permanent: true },
    { source: "/ingest", destination: "/orders/new", permanent: true },
    { source: "/ingest/pdf", destination: "/orders/new", permanent: true },
  ],
  // The public declaration form keeps the Spanish URL its customers have; the
  // route folder is in English like the others.
  rewrites: async () => [{ source: "/declaracion", destination: "/declaration" }],
  headers: async () => [
    { source: "/declaracion", headers: PUBLIC_FORM_HEADERS },
    { source: "/declaration", headers: PUBLIC_FORM_HEADERS },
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
