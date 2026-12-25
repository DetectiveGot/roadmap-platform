import { ApiError, NETWORK_ERROR } from "./errors";

// Without a limit, one stalled request could keep every tab waiting to refresh.
const TIMEOUT_MS = 60_000;

/** Sends one request. It never retries. */
export async function send(
  method: string,
  path: string,
  { body, signal }: { body?: unknown; signal?: AbortSignal } = {},
) {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is missing. See .env.example.");
  }
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    return await fetch(baseUrl + path, {
      method,
      credentials: "include",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch (cause) {
    // Cancelling on purpose, such as when leaving a page, is not a failure.
    if (signal?.aborted) throw cause;
    throw new ApiError(NETWORK_ERROR, { cause });
  }
}
