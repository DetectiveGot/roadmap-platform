import { createContext, useContext } from "react";
import type { components } from "@/lib/api/schema";

export type User = components["schemas"]["User"];

/** Set by `SessionGate`. */
export const AccountContext = createContext<{
  user: User;
  logOut: () => Promise<void>;
} | null>(null);

/** The signed-in user. Only works inside `SessionGate`. */
export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount needs a SessionGate around it.");
  return account;
}
