import { ApiError } from "../api/client";

/** The server's message for an API error, otherwise the given fallback. */
export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof ApiError ? e.message : fallback;
}
