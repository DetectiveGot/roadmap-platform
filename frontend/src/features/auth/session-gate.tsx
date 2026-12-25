"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/button";
import { ErrorMessage } from "@/components/message";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { request } from "@/lib/api/request";
import type { components } from "@/lib/api/schema";
import { onSessionEnded } from "@/lib/api/session";
import { SignIn, type SignInReason } from "./sign-in";

type User = components["schemas"]["User"];

type Session =
  | { status: "loading" }
  | { status: "failed"; error: unknown }
  | { status: "signed-out"; reason: SignInReason }
  | { status: "signed-in"; user: User };

const AccountContext = createContext<{
  user: User;
  logOut: () => Promise<void>;
} | null>(null);

/** The signed-in user. Only works inside `SessionGate`. */
export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount needs a SessionGate around it.");
  return account;
}

function isSignedOut(error: unknown) {
  return error instanceof ApiError && error.code === "UNAUTHORIZED";
}

/**
 * The backend returns here with ?auth_error=... when Google sign-in did not
 * finish. Removing it stops the message from coming back after a reload.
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

/** Shows `children` to a signed-in user, and the sign-in screen to others. */
export function SessionGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const page = new AbortController();
    request("get", "/auth/me", { signal: page.signal }).then(
      (user) => {
        if (page.signal.aborted) return;
        takeSignInError();
        setSession({ status: "signed-in", user });
      },
      (error: unknown) => {
        if (page.signal.aborted) return;
        if (isSignedOut(error)) {
          const reason = takeSignInError() ? "failed" : "new";
          setSession({ status: "signed-out", reason });
        } else {
          // Anything else is our own mistake, such as a missing setting.
          if (!(error instanceof ApiError)) console.error(error);
          setSession({ status: "failed", error });
        }
      },
    );
    return () => page.abort();
  }, [attempt]);

  useEffect(
    () =>
      onSessionEnded(() =>
        // A late answer must not replace the screen shown after logging out.
        setSession((current) =>
          current.status === "signed-in"
            ? { status: "signed-out", reason: "expired" }
            : current,
        ),
      ),
    [],
  );

  // All tabs share one login, so each tells the others who is signed in: a user
  // ID, or null after logging out. Sending and listening use the same channel,
  // because a channel never receives its own messages.
  const tabs = useRef<BroadcastChannel>(null);
  const userId = useRef<string>(null);
  useEffect(() => {
    const channel = new BroadcastChannel("session");
    tabs.current = channel;
    channel.onmessage = ({ data }: MessageEvent<string | null>) => {
      if (data && data === userId.current) return;
      // Hide this tab's content at once, then let the backend confirm.
      setSession({ status: "loading" });
      setAttempt((current) => current + 1);
    };
    return () => channel.close();
  }, []);

  // A layout effect, so this is set by the time the page is visible.
  useLayoutEffect(() => {
    userId.current = session.status === "signed-in" ? session.user.id : null;
    if (userId.current) tabs.current?.postMessage(userId.current);
  }, [session]);

  async function logOut() {
    try {
      await request("post", "/auth/logout");
    } catch (error) {
      // The session was already over, which is what the user wanted.
      if (!isSignedOut(error)) throw error;
    }
    setSession({ status: "signed-out", reason: "new" });
    tabs.current?.postMessage(null);
  }

  switch (session.status) {
    case "loading":
      return (
        <main className="flex min-h-dvh items-center justify-center">
          <p role="status" className="text-sub">
            Loading…
          </p>
        </main>
      );
    case "failed":
      return (
        <main className="mx-auto max-w-4xl px-4 py-24">
          <ErrorMessage
            title="Your account didn’t load"
            description={errorMessage(session.error)}
          >
            <Button
              onClick={() => {
                setSession({ status: "loading" });
                setAttempt((current) => current + 1);
              }}
            >
              Try again
            </Button>
          </ErrorMessage>
        </main>
      );
    case "signed-out":
      return <SignIn reason={session.reason} />;
    case "signed-in":
      return (
        <AccountContext value={{ user: session.user, logOut }}>
          {children}
        </AccountContext>
      );
  }
}
