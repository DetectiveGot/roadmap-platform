/** The request may or may not have reached the backend. */
export const NETWORK_ERROR = "NETWORK_ERROR";
/** The backend answered with something other than its usual JSON error. */
export const UNEXPECTED_RESPONSE = "UNEXPECTED_RESPONSE";

/** Every failed request throws this. Decide what to do from `code`. */
export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, options?: ErrorOptions) {
    super(code, options);
    this.name = "ApiError";
    this.code = code;
  }
}

export async function errorFromResponse(response: Response) {
  // Some errors, such as an unknown address, are plain text.
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "code" in body &&
    typeof body.code === "string"
  ) {
    return new ApiError(body.code);
  }
  return new ApiError(UNEXPECTED_RESPONSE);
}

/**
 * The change may have been saved even though it failed here. Anything else is a
 * clear no from the backend.
 */
export function isUnconfirmed(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.code === NETWORK_ERROR || error.code === UNEXPECTED_RESPONSE)
  );
}

/** For a read by ID: it was deleted, belongs to someone else, or never existed. */
export function isMissing(error: unknown) {
  return (
    error instanceof ApiError &&
    // The backend answers INVALID_REQUEST when the ID is not a real ID.
    (error.code === "NOT_FOUND" || error.code === "INVALID_REQUEST")
  );
}

/**
 * For an error that means the change is already done, such as deleting something
 * that is already gone.
 */
export async function ignoreCode(code: string, change: Promise<unknown>) {
  try {
    await change;
  } catch (error) {
    if (error instanceof ApiError && error.code === code) return;
    throw error;
  }
}

const MESSAGES = new Map([
  [NETWORK_ERROR, "We couldn't reach the server. Check your connection."],
  ["UNAUTHORIZED", "Your session has ended. Sign in again to continue."],
  ["NOT_FOUND", "This item no longer exists."],
  ["PAYLOAD_TOO_LARGE", "This is too large to save. Try making it shorter."],
]);

/** General wording. A feature can handle its own codes first. */
export function errorMessage(error: unknown) {
  const known = error instanceof ApiError && MESSAGES.get(error.code);
  return known || "Something went wrong. Try again in a moment.";
}
