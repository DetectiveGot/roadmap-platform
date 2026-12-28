"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { ApiError } from "@/lib/api/errors";
import { request } from "@/lib/api/request";

const SignedInContext = createContext(false);

/** Whether the visitor is already signed in. `false` until that is known. */
export const useSignedIn = () => useContext(SignedInContext);

/**
 * Asks the backend once who is visiting. The page never waits for the answer:
 * it is made for visitors, and stays that way if the backend can't be reached.
 */
export function SignedInCheck({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const page = new AbortController();
    request("get", "/auth/me", { signal: page.signal }).then(
      () => {
        if (!page.signal.aborted) setSignedIn(true);
      },
      (error: unknown) => {
        // Anything else is our own mistake, such as a missing setting.
        if (!page.signal.aborted && !(error instanceof ApiError))
          console.error(error);
      },
    );
    return () => page.abort();
  }, []);

  return <SignedInContext value={signedIn}>{children}</SignedInContext>;
}
