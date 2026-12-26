"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { buttonStyles } from "@/components/button";
import { cn } from "@/lib/cn";
import { GOOGLE_SIGN_IN_URL } from "@/lib/api/session";

/** Why the user sees this screen. "failed" also covers cancelling at Google. */
export type SignInReason = "new" | "failed" | "expired";

export function SignIn({ reason }: { reason: SignInReason }) {
  const expired = reason === "expired";
  const heading = useRef<HTMLHeadingElement>(null);

  // This replaces the whole screen, so keyboard and screen reader users would
  // otherwise be left on something that no longer exists.
  useEffect(() => heading.current?.focus(), []);

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="flex w-full max-w-110 flex-col gap-6 sm:rounded-xl sm:border sm:border-outline sm:bg-panel sm:p-10">
        <p className="text-lg font-semibold text-brand">Roadmap</p>
        <div className="flex flex-col gap-2">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-3xl font-semibold outline-none"
          >
            {expired ? "Sign in to continue" : "Plan what you learn"}
          </h1>
          <p className="text-sub">
            {expired
              ? "Your session ended. Your saved roadmaps will be here when you’re back."
              : "Organize topics, see what comes first, and keep your notes beside them."}
          </p>
        </div>
        {reason === "failed" && (
          <p
            role="alert"
            className="flex gap-2.5 rounded-md border border-outline bg-panel px-3.5 py-3.5 text-sm sm:border-transparent sm:bg-raised"
          >
            <CircleAlert
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-danger"
            />
            Google sign-in didn’t finish. Try again.
          </p>
        )}
        <a
          href={GOOGLE_SIGN_IN_URL}
          className={cn(buttonStyles(), "h-12 sm:h-10")}
        >
          Continue with Google
        </a>
      </div>
    </main>
  );
}
