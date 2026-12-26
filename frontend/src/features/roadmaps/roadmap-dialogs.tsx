"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/button";
import { Dialog, DialogActions } from "@/components/dialog";
import { Notice } from "@/components/message";
import { TextArea, TextField } from "@/components/text-field";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type Roadmap,
  type RoadmapText,
  toBody,
  useCreateRoadmap,
  useDeleteRoadmap,
  useEditRoadmap,
} from "@/lib/api/roadmaps";

export const NO_TEXT: RoadmapText = { title: "", description: "" };

/**
 * `onClose` receives the text to bring back next time. It is empty unless the
 * user left to check whether the roadmap was created.
 */
export function CreateRoadmapDialog({
  initial,
  onClose,
}: {
  initial: RoadmapText;
  onClose: (keep: RoadmapText) => void;
}) {
  const router = useRouter();
  const create = useCreateRoadmap();
  // Set at once, unlike `isPending`, so two quick presses create one roadmap.
  const sending = useRef(false);
  const unconfirmed = isUnconfirmed(create.error);
  return (
    <RoadmapForm
      heading="Create roadmap"
      initial={initial}
      problem={
        create.error && {
          title: unconfirmed
            ? "We couldn’t confirm your roadmap was created"
            : "We couldn’t create your roadmap",
          description: unconfirmed
            ? "Your text is still here. Check your list before trying again, so you don’t create it twice."
            : errorMessage(create.error),
        }
      }
      submitLabel={unconfirmed ? "Create again" : "Create roadmap"}
      closeLabel={unconfirmed ? "Check my list" : "Cancel"}
      // Stays busy after saving, until the new roadmap's page replaces this one.
      busy={create.isPending || create.isSuccess}
      onSubmit={(text) => {
        if (sending.current) return;
        sending.current = true;
        create.mutate(text, {
          onSuccess: (roadmap) => router.push(`/roadmaps/${roadmap.id}`),
          onError: () => {
            sending.current = false;
          },
        });
      }}
      onClose={(text) => onClose(unconfirmed ? text : NO_TEXT)}
    />
  );
}

export function EditRoadmapDialog({
  roadmap,
  onClose,
}: {
  roadmap: Roadmap;
  onClose: () => void;
}) {
  const edit = useEditRoadmap(roadmap.id);
  // `roadmap` can reload while the form is open. Comparing with that would make
  // an edit from another tab look like a change made here.
  const [opened] = useState({
    title: roadmap.title,
    description: roadmap.description ?? "",
  });
  const unconfirmed = isUnconfirmed(edit.error);
  return (
    <RoadmapForm
      heading="Edit roadmap"
      initial={opened}
      problem={
        edit.error && {
          title: unconfirmed
            ? "We couldn’t confirm your changes were saved"
            : "We couldn’t save your changes",
          description: unconfirmed
            ? "Your text is still here. Check your connection, then save again."
            : errorMessage(edit.error),
        }
      }
      submitLabel={unconfirmed ? "Save again" : "Save changes"}
      closeLabel="Cancel"
      busy={edit.isPending}
      onSubmit={(text) => {
        const { title, description } = toBody(text);
        const before = toBody(opened);
        // A failed try may still have been saved, so send its fields again even
        // if the user changed them back.
        const tried = edit.variables ?? {};
        const changes = {
          ...((title !== before.title || "title" in tried) && { title }),
          ...((description !== before.description ||
            "description" in tried) && { description }),
        };
        if (Object.keys(changes).length === 0) return onClose();
        edit.mutate(changes, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}

export function DeleteRoadmapDialog({
  roadmap,
  onDeleted,
  onClose,
}: {
  roadmap: Roadmap;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const remove = useDeleteRoadmap(roadmap.id);
  const unconfirmed = isUnconfirmed(remove.error);
  // Stays busy after deleting, until another page replaces this one.
  const busy = remove.isPending || remove.isSuccess;
  return (
    <Dialog
      title={`Delete ${roadmap.title}?`}
      describedBy="delete-roadmap-warning"
      busy={busy}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        {remove.error && (
          <Notice
            title={
              unconfirmed
                ? "We couldn’t confirm this roadmap was deleted"
                : "We couldn’t delete this roadmap"
            }
            description={
              unconfirmed
                ? "Check your connection, then try again."
                : errorMessage(remove.error)
            }
          />
        )}
        <p id="delete-roadmap-warning" className="text-sub">
          This permanently deletes the roadmap and all its topics,
          prerequisites, notes and resources. You can’t undo this.
        </p>
      </div>
      <DialogActions>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => remove.mutate(undefined, { onSuccess: onDeleted })}
        >
          {busy
            ? "Deleting…"
            : remove.error
              ? "Try again"
              : "Delete roadmap"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function RoadmapForm({
  heading,
  initial,
  problem,
  submitLabel,
  closeLabel,
  busy,
  onSubmit,
  onClose,
}: {
  heading: string;
  initial: RoadmapText;
  problem: { title: string; description: string } | null;
  submitLabel: string;
  closeLabel: string;
  busy: boolean;
  onSubmit: (text: RoadmapText) => void;
  onClose: (text: RoadmapText) => void;
}) {
  const [text, setText] = useState(initial);
  const [titleMissing, setTitleMissing] = useState(false);
  const titleField = useRef<HTMLInputElement>(null);

  return (
    <Dialog title={heading} busy={busy} onClose={() => onClose(text)}>
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          if (!text.title.trim()) {
            setTitleMissing(true);
            titleField.current?.focus();
            return;
          }
          onSubmit(text);
        }}
      >
        <div className="flex flex-col gap-5">
          {problem && <Notice {...problem} />}
          <TextField
            ref={titleField}
            label="Title"
            required
            disabled={busy}
            value={text.title}
            onChange={(title) => {
              setText({ ...text, title });
              setTitleMissing(false);
            }}
            error={titleMissing ? "Enter a title" : undefined}
          />
          <TextArea
            label="Description"
            disabled={busy}
            value={text.description}
            onChange={(description) => setText({ ...text, description })}
          />
        </div>
        <DialogActions>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => onClose(text)}
          >
            {closeLabel}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
