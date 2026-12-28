"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { useSignedIn } from "./signed-in";

/**
 * The backend returns here with ?auth_error=... when Google sign-in failed or
 * was cancelled. Removing it stops the message from coming back after a reload.
 */
function takeSignInError() {
  const url = new URL(window.location.href);
  const failed = url.searchParams.has("auth_error");
  if (failed) {
    url.searchParams.delete("auth_error");
    window.history.replaceState(null, "", url);
  }
  return failed;
}

/** Says that Google sign-in did not finish, unless it no longer matters. */
export function SignInError() {
  const signedIn = useSignedIn();
  const [failed, setFailed] = useState(false);

  // The page is built ahead of time, so only the browser knows the address.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (takeSignInError()) setFailed(true);
  }, []);

  if (!failed || signedIn) return null;
  return (
    <p
      role="alert"
      className="mb-4 flex max-w-105 gap-2.5 rounded-md border border-outline bg-panel px-3.5 py-3.5 text-sm"
    >
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
      Google sign-in didn’t finish. Try again.
    </p>
  );
}
