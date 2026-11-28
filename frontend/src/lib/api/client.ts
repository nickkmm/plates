import createClient from "openapi-fetch";
import type { paths } from "@/lib/api/schema";

// The paths in openapi.json already start with /api, so requests go to the
// same origin the page was served from.
export const api = createClient<paths>({
  baseUrl: "",
  // The session lives in the access-token cookie.
  credentials: "include",
  // Required on every /api request (docs/WEB.md, "JSON API (/api)").
  headers: { "X-Requested-With": "XMLHttpRequest" },
});
