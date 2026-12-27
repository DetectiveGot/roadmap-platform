"use client";

import { type ReactNode, useId } from "react";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import { Button } from "./button";
import { Dialog, DialogActions } from "./dialog";
import { Notice } from "./message";

/** Asks before deleting something, and says if it did not work. */
export function DeleteDialog({
  title,
  kind,
  busy,
  error,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  /** What is deleted, for the button and messages. */
  kind: "roadmap" | "topic" | "resource" | "note";
  busy: boolean;
  error: Error | null;
  onDelete: () => void;
  onClose: () => void;
  /** What will be lost. */
  children: ReactNode;
}) {
  const warningId = useId();
  const unconfirmed = isUnconfirmed(error);
  return (
    <Dialog
      title={`Delete ${title}?`}
      describedBy={warningId}
      busy={busy}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        {error && (
          <Notice
            title={
              unconfirmed
                ? `We couldn’t confirm this ${kind} was deleted`
                : `We couldn’t delete this ${kind}`
            }
            description={
              unconfirmed
                ? "Check your connection, then try again."
                : errorMessage(error)
            }
          />
        )}
        <div id={warningId} className="flex flex-col gap-5 text-sub">
          {children}
        </div>
      </div>
      <DialogActions>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" disabled={busy} onClick={onDelete}>
          {busy ? "Deleting…" : error ? "Try again" : `Delete ${kind}`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
