import { useRef, useState } from "react";
import { Button } from "@/components/button";
import { DeleteDialog } from "@/components/delete-dialog";
import { Dialog, DialogActions } from "@/components/dialog";
import { Notice } from "@/components/message";
import { TextField } from "@/components/text-field";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type Resource,
  useAddResource,
  useDeleteResource,
  useEditResource,
} from "@/lib/api/resources";
import type { Topic } from "@/lib/api/topics";
import {
  type AddressProblem,
  addressProblem,
  cleanAddress,
} from "@/lib/web-address";
import { textActionStyles } from "./details-section";

export type ResourceText = Pick<Resource, "title" | "url">;

/**
 * `onClose` receives the text to bring back next time. It is `null` unless the
 * user left to check whether the resource was added.
 */
export function AddResourceDialog({
  topicId,
  initial,
  onAdded,
  onClose,
}: {
  topicId: string;
  initial: ResourceText;
  onAdded: () => void;
  onClose: (keep: ResourceText | null) => void;
}) {
  const add = useAddResource(topicId);
  // Set at once, unlike `isPending`, so two quick presses add one resource.
  const sending = useRef(false);
  const unconfirmed = isUnconfirmed(add.error);
  return (
    <ResourceForm
      heading="Add resource"
      initial={initial}
      problem={
        add.error && {
          title: unconfirmed
            ? "We couldn’t confirm your resource was added"
            : "We couldn’t add your resource",
          description: unconfirmed
            ? "Your text is still here. Check your resources before trying again."
            : describeRefusal(
                add.error,
                "This topic no longer exists. Copy your text before closing this.",
              ),
        }
      }
      submitLabel={unconfirmed ? "Add again" : "Add resource"}
      closeLabel={unconfirmed ? "Check my resources" : "Cancel"}
      busy={add.isPending}
      onSubmit={(text) => {
        if (sending.current) return;
        sending.current = true;
        add.mutate(text, {
          onSuccess: onAdded,
          onSettled: () => {
            sending.current = false;
          },
        });
      }}
      onClose={(text) => onClose(unconfirmed ? text : null)}
    />
  );
}

export function EditResourceDialog({
  resource,
  onClose,
}: {
  resource: Resource;
  onClose: () => void;
}) {
  const edit = useEditResource(resource);
  const unconfirmed = isUnconfirmed(edit.error);
  return (
    <ResourceForm
      heading="Edit resource"
      initial={resource}
      savedUrl={resource.url}
      problem={
        edit.error && {
          title: unconfirmed
            ? "We couldn’t confirm your changes were saved"
            : "We couldn’t save your changes",
          description: unconfirmed
            ? "Your text is still here. Check your connection, then save again."
            : describeRefusal(edit.error, "This resource no longer exists."),
        }
      }
      submitLabel={unconfirmed ? "Save again" : "Save changes"}
      busy={edit.isPending}
      onSubmit={({ title, url }) => {
        // A failed try may have been saved, so its fields are sent again even
        // if the user changed them back.
        const tried = edit.variables ?? {};
        const changes = {
          ...((title !== resource.title || "title" in tried) && { title }),
          ...((url !== resource.url || "url" in tried) && { url }),
        };
        if (Object.keys(changes).length === 0) return onClose();
        edit.mutate(changes, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}

export function DeleteResourceDialog({
  resource,
  topic,
  onDeleted,
  onClose,
}: {
  resource: Resource;
  topic: Topic;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const remove = useDeleteResource(resource);
  return (
    <DeleteDialog
      title={resource.title}
      kind="resource"
      busy={remove.isPending}
      error={remove.error}
      onDelete={() => remove.mutate(undefined, { onSuccess: onDeleted })}
      onClose={onClose}
    >
      <p>
        This removes the link from {topic.title}. The page itself isn’t affected.
      </p>
    </DeleteDialog>
  );
}

function ResourceForm({
  heading,
  initial,
  savedUrl,
  problem,
  submitLabel,
  closeLabel = "Cancel",
  busy,
  onSubmit,
  onClose,
}: {
  heading: string;
  initial: ResourceText;
  /** Accepted as it is, so an older "http://" resource can still be renamed. */
  savedUrl?: string;
  problem: { title: string; description: string } | null;
  submitLabel: string;
  closeLabel?: string;
  busy: boolean;
  /** Only called with text that can be saved. */
  onSubmit: (text: ResourceText) => void;
  onClose: (text: ResourceText) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [url, setUrl] = useState(initial.url);
  const [titleMissing, setTitleMissing] = useState(false);
  const [urlProblem, setUrlProblem] = useState<AddressProblem | null>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const urlField = useRef<HTMLInputElement>(null);
  const suggestion = urlProblem?.suggestion;

  function changeUrl(next: string) {
    setUrl(next);
    setUrlProblem(null);
  }

  function submit() {
    const text = { title: title.trim(), url: cleanAddress(url) };
    const problemFound = text.url === savedUrl ? null : addressProblem(text.url);
    setTitleMissing(!text.title);
    setUrlProblem(problemFound);
    if (!text.title) titleField.current?.focus();
    else if (problemFound) urlField.current?.focus();
    else onSubmit(text);
  }

  return (
    <Dialog title={heading} busy={busy} onClose={() => onClose({ title, url })}>
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) submit();
        }}
      >
        <div className="flex flex-col gap-5">
          {problem && <Notice {...problem} />}
          <TextField
            ref={titleField}
            label="Title"
            required
            disabled={busy}
            value={title}
            onChange={(next) => {
              setTitle(next);
              setTitleMissing(false);
            }}
            error={titleMissing ? "Enter a title" : undefined}
          />
          <div className="flex flex-col gap-1.5">
            <TextField
              ref={urlField}
              label="Web address"
              required
              // The phone keyboard with "/" and ".".
              inputMode="url"
              disabled={busy}
              value={url}
              onChange={changeUrl}
              error={urlProblem?.message}
            />
            {suggestion && (
              <button
                type="button"
                className={`${textActionStyles} h-auto min-h-11 md:h-auto wrap-anywhere`}
                onClick={() => {
                  changeUrl(suggestion);
                  urlField.current?.focus();
                }}
              >
                Use {suggestion}
              </button>
            )}
          </div>
        </div>
        <DialogActions>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => onClose({ title, url })}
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

function describeRefusal(error: Error, whenMissing: string) {
  switch (error instanceof ApiError && error.code) {
    case "NOT_FOUND":
      return whenMissing;
    case "INVALID_REQUEST":
      return "Check the title and the web address, then try again.";
    default:
      return errorMessage(error);
  }
}
