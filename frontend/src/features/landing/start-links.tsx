"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/button";
import { GOOGLE_SIGN_IN_URL } from "@/lib/api/session";
import { cn } from "@/lib/cn";
import { useSignedIn } from "./signed-in";

/** The main button: starts Google sign-in, or opens the app. */
export function StartLink() {
  const styles = cn(buttonStyles(), "h-12 max-md:w-full md:w-55");
  return useSignedIn() ? (
    <Link href="/roadmaps" className={styles}>
      Open my roadmaps
    </Link>
  ) : (
    <a href={GOOGLE_SIGN_IN_URL} className={styles}>
      Continue with Google
    </a>
  );
}

/** The small button at the top. */
export function HeaderLink() {
  const styles = cn(
    buttonStyles({ variant: "secondary" }),
    "border border-outline max-md:h-11",
  );
  return useSignedIn() ? (
    // Phones have no room for it, and the main button is close by.
    <Link href="/roadmaps" className={cn(styles, "max-md:hidden")}>
      Open my roadmaps
    </Link>
  ) : (
    <a href={GOOGLE_SIGN_IN_URL} className={styles}>
      Sign in
    </a>
  );
}
