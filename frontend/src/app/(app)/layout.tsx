import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/features/auth/account-menu";
import { SessionGate } from "@/features/auth/session-gate";
import { DataProvider } from "@/lib/api/data-provider";

/** Every page in this folder needs a signed-in user. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <header className="flex h-14 items-center justify-between pr-3.5 pl-5 sm:pr-4 sm:pl-6">
        <Link href="/" className="text-lg font-semibold text-brand">
          Roadmap
        </Link>
        <AccountMenu />
      </header>
      <DataProvider>{children}</DataProvider>
    </SessionGate>
  );
}
