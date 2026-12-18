import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { declarationFormQuery } from "@/features/declarations/api/use-declaration-form-options";
import { networkError } from "@/lib/api/errors";

// The server refuses a token younger than 3 seconds or older than 2 hours
// (app/declarations/antispam.py). The age counts when the whole request has
// arrived, so the upper limit leaves time for a slow upload.
export const MIN_TOKEN_AGE_MS = 3_000;
export const MAX_TOKEN_AGE_MS = 110 * 60_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Asks for a new form token; throws an ApiError when there is none. */
export async function renewFormToken(client: QueryClient): Promise<void> {
  // Offline the query would wait, paused, instead of failing.
  if (!onlineManager.isOnline()) throw networkError();
  await client.fetchQuery({ ...declarationFormQuery, staleTime: 0, retry: false });
}

/**
 * A form token the server will take: renewed when too old, and held back until
 * it is old enough. Its age counts from when it was received, which is never
 * before the server issued it. A refetch meanwhile replaces it, so the age is
 * checked again after every wait.
 */
export async function usableFormToken(client: QueryClient): Promise<string> {
  for (;;) {
    const state = client.getQueryState(declarationFormQuery.queryKey);
    const age = state?.data ? Date.now() - state.dataUpdatedAt : Infinity;
    if (!state?.data || age > MAX_TOKEN_AGE_MS) await renewFormToken(client);
    else if (age < MIN_TOKEN_AGE_MS) await sleep(MIN_TOKEN_AGE_MS - age);
    else return state.data.form_token;
  }
}
