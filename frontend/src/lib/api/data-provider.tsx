"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ApiError, NETWORK_ERROR } from "./errors";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Moving between screens within this time does not load data again.
        staleTime: 30_000,
        // Only a lost connection is worth a second try.
        retry: (failures, error) =>
          failures < 1 &&
          error instanceof ApiError &&
          error.code === NETWORK_ERROR,
        // Show an error when offline. The default waits without saying so.
        networkMode: "always",
        // "always" turns this off, so ask for it: load again once back online.
        refetchOnReconnect: true,
      },
      mutations: {
        // The default holds changes made offline and sends them later. A change
        // must never be sent without the user knowing.
        networkMode: "always",
        retry: false,
      },
    },
  });
}

/**
 * Holds the data loaded from the backend. Keep this inside `SessionGate`: it is
 * then removed on sign-out, so the next user never sees someone else's data.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
