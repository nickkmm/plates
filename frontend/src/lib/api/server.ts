import "server-only";
import { cookies } from "next/headers";
import createClient from "openapi-fetch";
import { toNetworkError } from "@/lib/api/errors";
import type { paths } from "@/lib/api/schema";

// For server components and route handlers: calls the Flask API on the
// internal network with the cookies of the incoming request. A new client per
// call, so nothing is shared between requests. No refresh here: a 401 maps to
// an ApiError (unwrap in @/lib/api/errors) and the page decides what to do.
export async function getServerApi() {
  const apiUrl = process.env.API_INTERNAL_URL;
  if (!apiUrl) {
    throw new Error(
      "API_INTERNAL_URL is not set: the server-side API client needs the internal URL of the Flask API.",
    );
  }
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  const client = createClient<paths>({
    baseUrl: apiUrl.replace(/\/+$/, ""),
    headers: {
      "X-Requested-With": "XMLHttpRequest",
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    fetch: (request) => fetch(request),
  });
  client.use({ onError: toNetworkError });
  return client;
}
