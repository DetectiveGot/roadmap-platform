"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { DeleteDialog } from "@/components/delete-dialog";
import { TextFormDialog } from "@/components/text-form-dialog";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type Roadmap,
  useCreateRoadmap,
  useDeleteRoadmap,
  useEditRoadmap,
} from "@/lib/api/roadmaps";
import { changedFields, NO_TEXT, type TitleText } from "@/lib/title-text";

/**
 * `onClose` receives the text to bring back next time. It is empty unless the
 * user left to check whether the roadmap was created.
 */
export function CreateRoadmapDialog({
  initial,
  onClose,
}: {
  initial: TitleText;
  onClose: (keep: TitleText) => void;
}) {
  const router = useRouter();
  const create = useCreateRoadmap();
  // Set at once, unlike `isPending`, so two quick presses create one roadmap.
  const sending = useRef(false);
  const unconfirmed = isUnconfirmed(create.error);
  return (
    <TextFormDialog
      title="Create roadmap"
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
    <TextFormDialog
      title="Edit roadmap"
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
      busy={edit.isPending}
      onSubmit={(text) => {
        const changes = changedFields(opened, text, edit.variables);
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
  return (
    <DeleteDialog
      title={roadmap.title}
      kind="roadmap"
      // Stays busy after deleting, until another page replaces this one.
      busy={remove.isPending || remove.isSuccess}
      error={remove.error}
      onDelete={() => remove.mutate(undefined, { onSuccess: onDeleted })}
      onClose={onClose}
    >
      <p>
        This permanently deletes the roadmap and all its topics, prerequisites,
        notes and resources. You can’t undo this.
      </p>
    </DeleteDialog>
  );
}
