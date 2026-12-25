import { ApiError, errorFromResponse, NETWORK_ERROR } from "./errors";
import type { paths } from "./schema";
import { send } from "./send";
import {
  refreshAndResend,
  reportSessionEnded,
  withSessionLock,
} from "./session";

/*
 * These types read the API document, so a wrong address, a missing field or a
 * misspelled value is an error in the editor.
 */
type Method = "get" | "post" | "put" | "patch" | "delete";

/** Google sign-in is a page visit, and refreshing happens automatically. */
type NotCallable = "/auth/google" | "/auth/google/callback" | "/auth/refresh";

type PathFor<M extends Method> = Exclude<
  { [P in keyof paths]: paths[P] extends Record<M, object> ? P : never }[keyof paths],
  NotCallable
>;

type Operation<M extends Method, P extends keyof paths> =
  paths[P] extends Record<M, infer O> ? O : never;

type Options<O> = { signal?: AbortSignal } & (O extends {
  parameters: { path: infer Params };
}
  ? { params: Params }
  : { params?: never }) &
  (O extends { requestBody: { content: { "application/json": infer Body } } }
    ? { body: Body }
    : { body?: never });

/** `options` can be left out when nothing in it is required. */
type OptionsArgument<O> =
  Partial<Options<O>> extends Options<O>
    ? [options?: Options<O>]
    : [options: Options<O>];

type Result<O> = O extends {
  responses: { 200: { content: { "application/json": infer Data } } };
}
  ? Data
  : O extends {
        responses: { 201: { content: { "application/json": infer Data } } };
      }
    ? Data
    : undefined;

/**
 * Calls the backend and returns its data, or throws an `ApiError`.
 *
 *   await request("get", "/roadmaps");
 *   await request("patch", "/roadmaps/{roadmap_id}", {
 *     params: { roadmap_id: id },
 *     body: { title },
 *   });
 *
 * A request that lost its connection is never sent again, because the backend
 * may have already saved it.
 */
export function request<M extends Method, P extends PathFor<M>>(
  method: M,
  path: P,
  ...options: OptionsArgument<Operation<M, P>>
): Promise<Result<Operation<M, P>>>;
export async function request(
  method: Method,
  path: string,
  options: {
    params?: Record<string, string>;
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<unknown> {
  const { params = {}, body, signal } = options;
  const url = path.replace(/\{(\w+)\}/g, (_, name: string) =>
    encodeURIComponent(params[name]),
  );
  const sendOnce = () => send(method.toUpperCase(), url, { body, signal });

  let response: Response;
  if (path === "/auth/logout") {
    // Logging out uses the refresh token too, so it waits for any refresh.
    response = await withSessionLock(sendOnce, signal);
  } else {
    response = await sendOnce();
    // The backend rejects an expired login before doing anything, so even a
    // create is safe to send again here.
    if (response.status === 401) {
      response = await refreshAndResend(sendOnce, signal);
      if (response.status === 401) reportSessionEnded();
    }
  }

  if (!response.ok) {
    const error = await errorFromResponse(response);
    signal?.throwIfAborted();
    throw error;
  }
  if (response.status === 204) return undefined;
  try {
    return await response.json();
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError(NETWORK_ERROR, { cause });
  }
}
