import type { ReactNode } from "react";
import { AccountContext } from "./account";

/** For tests of pages that need a signed-in user. The user's ID is "me". */
export function FakeAccount({ children }: { children: ReactNode }) {
  const time = "2020-01-05T00:00:00Z";
  const user = {
    id: "me",
    name: "G. Rivera",
    email: "g@example.org",
    created_at: time,
    updated_at: time,
  };
  return (
    <AccountContext value={{ user, logOut: async () => {} }}>
      {children}
    </AccountContext>
  );
}
