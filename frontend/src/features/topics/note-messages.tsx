import { CircleAlert, Info } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Button } from "@/components/button";
import { Dialog, DialogActions } from "@/components/dialog";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import { cn } from "@/lib/cn";

const actionStyles = "h-11 shrink-0 px-2 md:h-10";

function NoteMessage({
  role,
  icon,
  text,
  children,
}: {
  role: "alert" | "status";
  icon: ReactNode;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={role}
      // On phones the buttons go below the text.
      className={cn(
        "flex flex-col gap-0.5 rounded-lg bg-raised px-3.5 pt-3.5 text-sm md:min-h-14 md:flex-row md:items-center md:gap-2.5 md:py-2 md:pr-2",
        children ? "pb-1" : "pb-3.5",
      )}
    >
      <div className="flex flex-1 gap-2.5 *:first:max-md:mt-0.5 md:items-center">
        {icon}
        <p className="flex-1">{text}</p>
      </div>
      {children && <div className="flex gap-2.5 max-md:pl-4.5">{children}</div>}
    </div>
  );
}

export function SaveProblem({
  error,
  isSaving,
  onRetry,
}: {
  error: unknown;
  isSaving: boolean;
  onRetry: () => void;
}) {
  const code = error instanceof ApiError ? error.code : null;
  // Sending the same text again cannot help with these two.
  const isFinal = code === "PAYLOAD_TOO_LARGE" || code === "NOT_FOUND";
  return (
    <NoteMessage
      role="alert"
      icon={<CircleAlert aria-hidden className="size-4 shrink-0 text-danger" />}
      text={
        code === "PAYLOAD_TOO_LARGE"
          ? "This note is too long to save. Make it shorter, and it saves again."
          : code === "NOT_FOUND"
            ? "This topic no longer exists. Copy your text if you want to keep it."
            : isUnconfirmed(error)
              ? "Your draft is still here. Check your connection, then try again."
              : `Your draft is still here. ${errorMessage(error)}`
      }
    >
      {!isFinal && (
        <Button
          variant="secondary"
          // Not `disabled`, because that would lose the keyboard focus.
          aria-disabled={isSaving}
          className={cn(
            actionStyles,
            "text-link",
            isSaving && "cursor-default opacity-50",
          )}
          onClick={() => !isSaving && onRetry()}
        >
          Try again
        </Button>
      )}
    </NoteMessage>
  );
}

/** Offers text from an earlier visit. It never comes back by itself. */
export function UnsavedTextFound({
  onRestore,
  onDiscard,
}: {
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <NoteMessage
      role="status"
      icon={<Info aria-hidden className="size-4 shrink-0 text-sub" />}
      text="You have text here that wasn’t saved."
    >
      <Button
        variant="secondary"
        className={cn(actionStyles, "text-link")}
        onClick={onRestore}
      >
        Restore it
      </Button>
      <Button variant="secondary" className={actionStyles} onClick={onDiscard}>
        Discard
      </Button>
    </NoteMessage>
  );
}

export function LeaveDialog({ onAnswer }: { onAnswer: (leave: boolean) => void }) {
  const warningId = useId();
  return (
    <Dialog
      title="Leave without saving?"
      describedBy={warningId}
      onClose={() => onAnswer(false)}
    >
      <p id={warningId} className="text-sub">
        Your latest changes to this note haven’t been saved. If you leave now,
        you’ll lose them.
      </p>
      <DialogActions>
        <Button variant="secondary" onClick={() => onAnswer(false)}>
          Keep editing
        </Button>
        <Button variant="danger" onClick={() => onAnswer(true)}>
          Discard changes
        </Button>
      </DialogActions>
    </Dialog>
  );
}
