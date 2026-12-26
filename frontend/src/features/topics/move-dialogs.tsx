"use client";

import { Check } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/button";
import { Dialog, DialogActions } from "@/components/dialog";
import { InfoNote, Notice } from "@/components/message";
import { STATUS_LABELS } from "@/components/status-icon";
import { ApiError, errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type Dependency,
  type Topic,
  type useDependencies,
  type useMoveTopic,
  useRemoveDependency,
} from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import {
  type Destination,
  destinationsFor,
  effectsOfMove,
} from "@/lib/topic-tree";

/** `null` is the top level, and `undefined` means nothing is chosen yet. */
export type MoveChoice = string | null | undefined;

export const linksOf = (dependencies: Dependency[] | undefined, id: string) =>
  (dependencies ?? []).filter(
    (link) => link.prerequisite_id === id || link.dependent_id === id,
  );

/**
 * "Move to…". A topic with prerequisite links cannot move, so the same dialog
 * first lists those links, and then offers the places to move to.
 */
export function MoveTopicDialog({
  topic: opened,
  topics,
  dependencies,
  move,
  choice,
  onChoose,
  onMove,
  onClose,
}: {
  topic: Topic;
  topics: Topic[];
  dependencies: ReturnType<typeof useDependencies>;
  move: ReturnType<typeof useMoveTopic>;
  choice: MoveChoice;
  onChoose: (choice: MoveChoice) => void;
  onMove: (parentId: string | null) => void;
  onClose: () => void;
}) {
  const remove = useRemoveDependency(opened.roadmap_id);
  const links = linksOf(dependencies.data, opened.id);
  const [hadLinks, setHadLinks] = useState(false);
  if (links.length > 0 && !hadLinks) setHadLinks(true);

  const step =
    links.length > 0
      ? "links"
      : hadLinks
        ? "links-removed"
        : dependencies.isPending
          ? "loading"
          : "choose";
  const [title, subtitle] = {
    links: [
      `${opened.title} can’t move yet`,
      "Remove its prerequisite links first",
    ],
    "links-removed": [
      `${opened.title} can move now`,
      "Its prerequisite links are removed. You can add new ones after moving it.",
    ],
    loading: [`Move ${opened.title}`, "Checking its prerequisite links…"],
    choose: [`Move ${opened.title}`, "Choose where it belongs"],
  }[step];

  return (
    <Dialog
      title={title}
      subtitle={subtitle}
      busy={move.isPending || remove.isPending}
      onClose={onClose}
    >
      {step === "choose" ? (
        <ChooseDestination
          opened={opened}
          topics={topics}
          move={move}
          choice={choice}
          onChoose={onChoose}
          onMove={onMove}
          onClose={onClose}
        />
      ) : (
        <>
          {step === "links" && (
            <PrerequisiteLinks
              topic={opened}
              topics={topics}
              links={links}
              remove={remove}
            />
          )}
          <DialogActions>
            <Button
              variant="secondary"
              disabled={remove.isPending}
              onClick={onClose}
            >
              Close
            </Button>
            {step === "links-removed" && (
              <Button
                onClick={() => {
                  // The refusal that led here is no longer true.
                  move.reset();
                  setHadLinks(false);
                }}
              >
                Choose where to move
              </Button>
            )}
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}

function PrerequisiteLinks({
  topic,
  topics,
  links,
  remove,
}: {
  topic: Topic;
  topics: Topic[];
  links: Dependency[];
  remove: ReturnType<typeof useRemoveDependency>;
}) {
  const titles = new Map(topics.map(({ id, title }) => [id, title]));
  const unconfirmed = isUnconfirmed(remove.error);
  return (
    <div className="flex flex-col gap-3">
      {remove.error && (
        <Notice
          title={
            unconfirmed
              ? "We couldn’t confirm the link was removed"
              : "We couldn’t remove the link"
          }
          description={
            unconfirmed
              ? "Check your connection, then try again."
              : errorMessage(remove.error)
          }
        />
      )}
      <ul className="flex max-h-[45dvh] flex-col gap-0.5 overflow-y-auto">
        {links.map((link) => {
          const needsOther = link.dependent_id === topic.id;
          const otherId = needsOther ? link.prerequisite_id : link.dependent_id;
          const title = titles.get(otherId) ?? "Another topic";
          const removing = remove.isPending && remove.variables === link;
          return (
            <li key={otherId} className="flex items-center gap-2.5 px-3 py-2">
              <div className="min-w-0 flex-1 wrap-anywhere">
                <p>{title}</p>
                <p className="text-sm text-sub">
                  {needsOther
                    ? `${topic.title} needs this`
                    : `Needs ${topic.title}`}
                </p>
              </div>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate(link)}
                className="h-11 shrink-0 cursor-pointer rounded-md px-2 text-sm font-semibold text-link disabled:cursor-default disabled:opacity-50"
              >
                {removing ? "Removing…" : "Remove"}
                <span className="sr-only"> link with {title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ChooseDestination({
  opened,
  topics,
  move,
  choice,
  onChoose,
  onMove,
  onClose,
}: {
  opened: Topic;
  topics: Topic[];
  move: ReturnType<typeof useMoveTopic>;
  choice: MoveChoice;
  onChoose: (choice: MoveChoice) => void;
  onMove: (parentId: string | null) => void;
  onClose: () => void;
}) {
  // The topic as it is now, because another tab can change it meanwhile.
  const topic = topics.find(({ id }) => id === opened.id);
  const destinations = topic ? destinationsFor(topics, topic) : [];
  const unconfirmed = isUnconfirmed(move.error);
  const chosen = destinations.find(({ id }) => id === choice);
  // A move that lost its connection may have worked, which makes the chosen
  // place the current one. Sending it again is safe and settles it.
  const canRetry = unconfirmed && move.variables?.parentId === choice;
  const canMove = chosen !== undefined && (!chosen.problem || canRetry);
  const effects =
    topic && canMove ? describeEffects(topics, topic, chosen.id) : null;

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (canMove && !move.isPending) onMove(chosen.id);
      }}
    >
      <div className="flex flex-col gap-5">
        {move.error && (
          <Notice
            title={
              unconfirmed
                ? `We couldn’t confirm ${opened.title} was moved`
                : `${opened.title} wasn’t moved`
            }
            description={
              unconfirmed
                ? "Check your connection, then try again."
                : topic
                  ? moveProblem(move.error)
                  : "It no longer exists. It may have been deleted in another tab."
            }
          />
        )}
        {topic && (
          <DestinationList
            destinations={destinations}
            choice={canMove ? choice : undefined}
            disabled={move.isPending}
            onChoose={onChoose}
          />
        )}
        {/* Always present, because screen readers only announce changes in it.
            The negative margin removes the gap above it while it is empty. */}
        <div role="status" className="empty:-mt-5">
          {effects && <InfoNote title={effects.title}>{effects.text}</InfoNote>}
        </div>
      </div>
      <DialogActions>
        <Button variant="secondary" disabled={move.isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          className="min-w-0"
          disabled={!canMove || move.isPending}
        >
          <span className="truncate">
            {move.isPending
              ? "Moving…"
              : !canMove
                ? "Move topic"
                : unconfirmed
                  ? "Try again"
                  : chosen.id === null
                    ? "Move to the top level"
                    : `Move to ${chosen.title}`}
          </span>
        </Button>
      </DialogActions>
    </form>
  );
}

function moveProblem(error: Error) {
  switch (error instanceof ApiError && error.code) {
    case "HIERARCHY_DEPTH_EXCEEDED":
    case "HIERARCHY_CYCLE":
    case "ROADMAP_MISMATCH":
    case "NOT_FOUND":
      return "This roadmap has changed since you opened it. The list is up to date now, so choose again.";
    case "TOPIC_HAS_DEPENDENCIES":
      return "Remove its prerequisite links first.";
    default:
      return errorMessage(error);
  }
}

const PROBLEMS = { current: "Current parent", "too-deep": "Too deep" };
const INDENTS = ["pl-3", "pl-8", "pl-13"];

function DestinationList({
  destinations,
  choice,
  disabled,
  onChoose,
}: {
  destinations: Destination[];
  choice: MoveChoice;
  disabled: boolean;
  onChoose: (choice: MoveChoice) => void;
}) {
  const name = useId();
  return (
    <fieldset
      disabled={disabled}
      className="flex max-h-[45dvh] flex-col gap-0.5 overflow-y-auto"
    >
      <legend className="sr-only">Where it belongs</legend>
      {destinations.map(({ id, title, depth, problem }) => (
        // `relative` keeps the hidden radio button inside its own row.
        <label
          key={id}
          className={cn(
            "relative flex h-11 shrink-0 items-center gap-2.5 rounded-md pr-3 -outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-link",
            INDENTS[depth],
            depth === 0 && "font-semibold",
            problem ? "text-muted" : "cursor-pointer",
            id === choice && "bg-raised font-semibold",
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={id === choice}
            disabled={problem !== null}
            onChange={() => onChoose(id)}
          />
          <span className="min-w-0 flex-1 truncate">{title}</span>
          {problem && (
            <span className="shrink-0 text-sm font-normal">
              {id === null ? "Already here" : PROBLEMS[problem]}
            </span>
          )}
          {id === choice && <Check aria-hidden className="size-4 shrink-0" />}
        </label>
      ))}
    </fieldset>
  );
}

/** What else changes, or `null` when no other topic is affected. */
function describeEffects(
  topics: Topic[],
  topic: Topic,
  parentId: string | null,
) {
  const { newParent, emptied } = effectsOfMove(topics, topic, parentId);
  const keeps = `${topic.title} keeps its ${topic.status === null ? "subtopics" : "status"}, notes and resources.`;
  if (newParent && emptied) {
    return {
      title: "Two other topics will change",
      text: `${newParent.title} will become a parent topic, so its ${STATUS_LABELS[newParent.status]} status will be removed. ${emptied.title} will have no subtopics left, so it will become Not started.`,
    };
  }
  if (newParent) {
    return {
      title: `${newParent.title} will become a parent topic`,
      text: `Its ${STATUS_LABELS[newParent.status]} status will be removed. ${keeps}`,
    };
  }
  if (emptied) {
    return {
      title: `${emptied.title} will have no subtopics left`,
      text: `It will become Not started. ${keeps}`,
    };
  }
  return null;
}

/** After dragging, when another topic's status would change. */
export function ConfirmMoveDialog({
  topic,
  topics,
  parentId,
  busy,
  onMove,
  onClose,
}: {
  topic: Topic;
  topics: Topic[];
  parentId: string | null;
  busy: boolean;
  onMove: () => void;
  onClose: () => void;
}) {
  const parent = topics.find(({ id }) => id === parentId);
  const effects = describeEffects(topics, topic, parentId);
  return (
    <Dialog
      title={
        parent
          ? `Move ${topic.title} into ${parent.title}?`
          : `Move ${topic.title} to the top level?`
      }
      describedBy="move-effects"
      busy={busy}
      onClose={onClose}
    >
      <p id="move-effects" className="text-sub wrap-anywhere">
        {effects && `${effects.title}. ${effects.text}`}
      </p>
      <DialogActions>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy} onClick={onMove}>
          {busy ? "Moving…" : "Move topic"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
