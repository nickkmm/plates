import { ApiError } from "@/lib/api/errors";

// A 4xx (a 404, a bad filter) won't change by asking again; network and
// server errors are retried twice. Every feature's queries share it.
export function retryUnlessClientError(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}
