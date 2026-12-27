"use client";

import { useState } from "react";
import {
  Menu,
  MenuContent,
  MenuDivider,
  MenuItem,
  MenuTrigger,
} from "@/components/menu";
import { ThemeMenu } from "@/components/theme-menu";
import { useAccount } from "@/lib/account";
import { errorMessage } from "@/lib/api/errors";

export function AccountMenu() {
  const { user, logOut } = useAccount();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogOut() {
    setLoggingOut(true);
    setError(null);
    try {
      await logOut();
      // Still here if the user chose to keep editing a note.
      setOpen(false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setLoggingOut(false);
    }
  }

  // Array.from keeps letters outside the basic range in one piece.
  const initial = Array.from(user.name.trim() || user.email)[0];

  return (
    <Menu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <MenuTrigger
        aria-label="Account"
        className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-outline bg-raised text-sm font-semibold uppercase sm:size-9"
      >
        {initial}
      </MenuTrigger>
      <MenuContent>
        <div className="flex flex-col gap-0.5 px-3 pt-2 pb-3 wrap-anywhere">
          <p className="font-semibold">{user.name}</p>
          <p className="text-sm text-muted">{user.email}</p>
        </div>
        <MenuDivider />
        <ThemeMenu />
        <MenuDivider />
        <MenuItem
          disabled={loggingOut}
          onSelect={(event) => {
            // Stay open, so that a problem can be shown here.
            event.preventDefault();
            void handleLogOut();
          }}
        >
          {loggingOut ? "Logging out…" : "Log out"}
        </MenuItem>
        {error && (
          <p role="alert" className="px-3 pb-2 text-sm text-danger">
            {error} You may still be signed in.
          </p>
        )}
      </MenuContent>
    </Menu>
  );
}
