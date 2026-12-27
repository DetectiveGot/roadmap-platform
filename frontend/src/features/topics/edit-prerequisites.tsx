import { type ReactNode, useState } from "react";
import { Button } from "@/components/button";
import { Dialog, DialogActions } from "@/components/dialog";
import { Notice } from "@/components/message";
import { StatusIcon } from "@/components/status-icon";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type Dependency,
  type Topic,
  useAddDependency,
  useRemoveDependency,
} from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { linkedTopics, prerequisiteChoices } from "@/lib/prerequisites";
import { DetailsSection } from "./details-section";
import { hasIcons } from "./topic-link";

/** Adds and removes what a topic needs first. Each change saves at once. */
export function EditPrerequisitesDialog({
  topic,
  topics,
  links,
  onClose,
}: {
  topic: Topic;
  topics: Topic[];
  links: Dependency[];
  onClose: () => void;
}) {
  const add = useAddDependency(topic.roadmap_id);
  const remove = useRemoveDependency(topic.roadmap_id);
  // The latest change, to show its progress or why it failed.
  const [change, setChange] = useState<{
    type: "add" | "remove";
    topic: Topic;
  } | null>(null);
  // Removed here, so they keep their place in the list and offer "Undo".
  const [removedIds, setRemovedIds] = useState<string[]>([]);

  const busy = add.isPending || remove.isPending;
  const linkTo = (id: string) =>
    links.find(
      (link) => link.prerequisite_id === id && link.dependent_id === topic.id,
    );
  const isRemoved = ({ id, parent_id }: Topic) =>
    removedIds.includes(id) && parent_id === topic.parent_id && !linkTo(id);

  const { prerequisites } = linkedTopics(topics, links, topic.id);
  const needed = topics.filter(
    (other) => prerequisites.includes(other) || isRemoved(other),
  );
  const choices = prerequisiteChoices(topics, links, topic).filter(
    (choice) => !isRemoved(choice.topic),
  );
  const parent = topics.find(({ id }) => id === topic.parent_id);
  const place = parent ? `in ${parent.title}` : "at the top level";

  function start(type: "add" | "remove", other: Topic) {
    if (busy) return;
    add.reset();
    remove.reset();
    setChange({ type, topic: other });
    const link = linkTo(other.id);
    if (type === "add") {
      add.mutate(
        { prerequisite_id: other.id, dependent_id: topic.id },
        {
          // A clear no: "Undo" cannot work, so list it as a normal choice.
          onError: (error) => {
            if (isUnconfirmed(error)) return;
            setRemovedIds((ids) => ids.filter((id) => id !== other.id));
          },
        },
      );
    } else if (link) {
      setRemovedIds((ids) => [...ids, other.id]);
      remove.mutate(link);
    }
  }

  const row = (other: Topic, action: ReactNode, note?: string) => (
    <PrerequisiteRow
      key={other.id}
      topic={other}
      indent={hasIcons([...needed, ...choices.map((choice) => choice.topic)])}
      note={note}
    >
      {action}
    </PrerequisiteRow>
  );
  const button = (type: "add" | "remove", other: Topic, label: string) => {
    const isLatest = change?.topic.id === other.id;
    const saving = busy && isLatest;
    const text = !saving ? label : change.type === "add" ? "Adding…" : "Removing…";
    return (
      <RowButton
        // The row can move to the other list, so its new button takes the focus.
        autoFocus={isLatest}
        name={`${text} ${other.title}`}
        busy={busy}
        saving={saving}
        onPress={() => start(type, other)}
      >
        {text}
      </RowButton>
    );
  };

  const error = add.error ?? remove.error;
  // A try that lost its connection may turn out to be saved after all.
  const isDone =
    change && (change.type === "add") === Boolean(linkTo(change.topic.id));

  return (
    <Dialog
      title={`Prerequisites for ${topic.title}`}
      subtitle={`Only topics ${place} can be added`}
      busy={busy}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        {error && change && !isDone && (
          <Notice {...describeFailure(error, change)} />
        )}
        <div className="flex max-h-[45dvh] flex-col gap-5 overflow-y-auto">
          <DetailsSection title="Needed first">
            {needed.length === 0 ? (
              <p className="text-sub">None yet</p>
            ) : (
              <ul>
                {needed.map((other) =>
                  isRemoved(other) ? (
                    <li key={other.id} className="flex items-center gap-2.5 px-3">
                      <p className="min-w-0 flex-1 text-sub wrap-anywhere">
                        {other.title} removed
                      </p>
                      {button("add", other, "Undo")}
                    </li>
                  ) : (
                    row(other, button("remove", other, "Remove"))
                  ),
                )}
              </ul>
            )}
          </DetailsSection>
          {(choices.length > 0 || needed.length === 0) && (
            <DetailsSection title="Add another">
              {choices.length === 0 ? (
                <p className="text-sub">There are no other topics {place} yet.</p>
              ) : (
                <ul>
                  {choices.map(({ topic: other, wouldLoop }) =>
                    wouldLoop
                      ? row(other, null, `Already depends on ${topic.title}`)
                      : row(other, button("add", other, "Add")),
                  )}
                </ul>
              )}
            </DetailsSection>
          )}
        </div>
      </div>
      <DialogActions>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function PrerequisiteRow({
  topic,
  indent,
  note,
  children,
}: {
  topic: Topic;
  indent: boolean;
  /** Why it cannot be added. */
  note?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex min-h-11 items-center gap-2.5 px-3">
      {topic.status ? (
        <StatusIcon status={topic.status} />
      ) : (
        indent && <span className="size-4 shrink-0" />
      )}
      <div className={cn("min-w-0 flex-1 py-2 wrap-anywhere", note && "text-muted")}>
        <p>{topic.title}</p>
        {note && <p className="text-xs">{note}</p>}
      </div>
      {children}
    </li>
  );
}

function RowButton({
  autoFocus,
  name,
  busy,
  saving,
  onPress,
  children,
}: {
  autoFocus: boolean;
  /** For screen readers, which hear the button without its row. */
  name: string;
  busy: boolean;
  /** This row's own change is being saved. */
  saving: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      aria-label={name}
      // Not `disabled`, because that would lose the keyboard focus.
      aria-disabled={busy}
      onClick={(event) => {
        // The second click of a double click could press "Undo".
        if (event.detail < 2) onPress();
      }}
      className={cn(
        "h-11 shrink-0 cursor-pointer rounded-md px-2 text-sm font-semibold text-link -outline-offset-2",
        busy && "cursor-default",
        busy && !saving && "opacity-50",
      )}
    >
      {children}
    </button>
  );
}

function describeFailure(
  error: Error,
  { type, topic }: { type: "add" | "remove"; topic: Topic },
) {
  const done = type === "add" ? "added" : "removed";
  if (isUnconfirmed(error)) {
    return {
      title: `We couldn’t confirm ${topic.title} was ${done}`,
      description: "Check your connection, then try again.",
    };
  }
  return {
    title: `${topic.title} wasn’t ${done}`,
    description: hasChanged(error)
      ? "The roadmap changed since you opened this. The list is now up to date."
      : errorMessage(error),
  };
}

/** Another tab changed the topics or links, so this is no longer allowed. */
function hasChanged(error: Error) {
  switch (error instanceof ApiError && error.code) {
    case "DEPENDENCY_CYCLE":
    case "DEPENDENCY_NOT_SIBLINGS":
    case "ROADMAP_MISMATCH":
    case "NOT_FOUND":
      return true;
    default:
      return false;
  }
}
