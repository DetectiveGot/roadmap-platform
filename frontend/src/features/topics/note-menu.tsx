import { Ellipsis } from "lucide-react";
import { useRef, useState } from "react";
import { buttonStyles } from "@/components/button";
import { useConfirmation } from "@/components/confirmation";
import { DeleteDialog } from "@/components/delete-dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";
import { cn } from "@/lib/cn";

/** The note's "⋯" button, and the question before deleting it. */
export function NoteMenu({
  topicTitle,
  onDelete,
}: {
  topicTitle: string;
  /** Fails if the note could not be deleted. */
  onDelete: () => Promise<void>;
}) {
  const confirm = useConfirmation();
  const wantsDelete = useRef(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  async function remove() {
    setBusy(true);
    try {
      await onDelete();
      confirm("Note deleted");
      setAsking(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem : new Error(String(problem)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Menu>
        <MenuTrigger
          aria-label="Actions for this note"
          className={cn(
            buttonStyles({ variant: "secondary" }),
            "size-11 shrink-0 px-0 md:size-9",
          )}
        >
          <Ellipsis aria-hidden className="size-4" />
        </MenuTrigger>
        <MenuContent
          className="sm:w-70"
          onClosed={() => {
            if (wantsDelete.current) {
              setError(null);
              setAsking(true);
            }
            wantsDelete.current = false;
          }}
        >
          <MenuItem
            className="text-danger"
            onSelect={() => (wantsDelete.current = true)}
          >
            Delete note
          </MenuItem>
        </MenuContent>
      </Menu>
      {asking && (
        <DeleteDialog
          title="this note"
          kind="note"
          busy={busy}
          error={error}
          onDelete={() => void remove()}
          onClose={() => setAsking(false)}
        >
          <p>
            This permanently deletes your note for {topicTitle}. You can’t undo
            this.
          </p>
        </DeleteDialog>
      )}
    </>
  );
}
