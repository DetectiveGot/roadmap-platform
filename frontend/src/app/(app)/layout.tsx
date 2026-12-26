import type { ReactNode } from "react";
import { ConfirmationProvider } from "@/components/confirmation";
import { SessionGate } from "@/features/auth/session-gate";
import { DataProvider } from "@/lib/api/data-provider";

/** Every page in this folder needs a signed-in user. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SessionGate>
      <DataProvider>
        <ConfirmationProvider>{children}</ConfirmationProvider>
      </DataProvider>
    </SessionGate>
  );
}
