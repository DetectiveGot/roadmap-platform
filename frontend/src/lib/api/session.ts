import { errorFromResponse } from "./errors";
import { send } from "./send";

/** Signing in is a page visit, not a request: Google shows its own page. */
export const GOOGLE_SIGN_IN_URL = `${process.env.NEXT_PUBLIC_API_URL}/auth/google`;

const listeners = new Set<() => void>();

/** Runs `listener` when any request finds that the session is over. */
export function onSessionEnded(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function reportSessionEnded() {
  listeners.forEach((listener) => listener());
}

/**
 * Only one tab at a time can hold this lock. A refresh token works once, and
 * the backend ends the session if it sees the same one again, so two tabs must
 * never refresh together. The browser frees the lock if a tab closes.
 *
 * `signal` stops the wait for the lock, not a task that has already started.
 *
 * Web Locks need HTTPS or localhost, which the login cookies need as well.
 */
export async function withSessionLock(
  task: () => Promise<Response>,
  signal?: AbortSignal,
) {
  return await navigator.locks.request("roadmap-session", { signal }, task);
}

/** Sends a request again after an expired login has been refreshed. */
export function refreshAndResend(
  resend: () => Promise<Response>,
  signal?: AbortSignal,
) {
  return withSessionLock(async () => {
    // Another tab may have refreshed while this one waited for the lock.
    const response = await resend();
    if (response.status !== 401) return response;

    // Do not pass `signal` here. If leaving a page cancelled this, the backend
    // could use up the old token while the browser misses the new one, which
    // would sign the user out.
    const refresh = await send("POST", "/auth/refresh");
    // The session is over, so the caller gets the original 401.
    if (refresh.status === 401) return response;
    // The backend had a problem, but the user is still signed in.
    if (!refresh.ok) throw await errorFromResponse(refresh);

    return resend();
  }, signal);
}
