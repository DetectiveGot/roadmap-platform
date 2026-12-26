"use client";

import {
  type DragEvent as ReactDragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { type Destination, destinationsFor, isLeaf } from "@/lib/topic-tree";
import { linksOf } from "./move-dialogs";
import { useOpenBranches } from "./open-branches";
import { useTopicActions } from "./topic-actions";

const OPEN_BRANCH_MS = 1_000;
/** Put this on each row with the topic's ID. An empty one is the top level. */
const TARGET = "data-drop-target";
const BLANK_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

type Point = { x: number; y: number };

/** Dragging topics in the explorer. "Move to…" does the same from a keyboard. */
export function useTopicDrag(topics: Topic[]) {
  const { drop, dependencies } = useTopicActions();
  const { open, show } = useOpenBranches();
  const [drag, setDrag] = useState<{ id: string; start: Point } | null>(null);
  /** `null` is the top level, and `undefined` is not over a row. */
  const [overId, setOverId] = useState<string | null | undefined>();
  const blankImage = useRef<HTMLImageElement>(null);

  // Loads early: the browser ignores an image that is not ready.
  useEffect(() => {
    blankImage.current = new Image();
    blankImage.current.src = BLANK_IMAGE;
  }, []);

  const topic = topics.find(({ id }) => id === drag?.id);
  const destinations = useMemo(
    () =>
      new Map(
        topic && destinationsFor(topics, topic).map((place) => [place.id, place]),
      ),
    [topics, topic],
  );
  const hasLinks = topic && linksOf(dependencies, topic.id).length > 0;
  const over = overId === undefined ? undefined : destinations.get(overId);
  const canDropOn = (place: Destination | undefined) =>
    place !== undefined && !place.problem && !hasLinks;

  const latest = useRef({ onDrop: drop, topic, destinations, canDropOn });
  useEffect(() => {
    latest.current = { onDrop: drop, topic, destinations, canDropOn };
  });

  const isDragging = topic !== undefined;
  useEffect(() => {
    if (!isDragging) return;
    const placeAt = (event: DragEvent) => {
      const row =
        event.target instanceof Element && event.target.closest(`[${TARGET}]`);
      if (!row) return undefined;
      return row.getAttribute(TARGET) || null;
    };
    const isAllowed = (id: string | null | undefined) =>
      id !== undefined &&
      latest.current.canDropOn(latest.current.destinations.get(id));

    function onDragOver(event: DragEvent) {
      const id = placeAt(event);
      setOverId(id);
      // Without this the browser refuses the drop.
      if (isAllowed(id)) event.preventDefault();
    }
    function onDrop(event: DragEvent) {
      const id = placeAt(event);
      const { topic, onDrop } = latest.current;
      if (topic && id !== undefined && isAllowed(id)) {
        event.preventDefault();
        onDrop(topic, id);
      }
      stop();
    }
    function stop() {
      setDrag(null);
      setOverId(undefined);
    }
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    document.addEventListener("dragend", stop);
    // If the topics load again during a drag, the dragged row can be replaced
    // and `dragend` never arrives. The pointer only moves once a drag is over.
    document.addEventListener("pointermove", stop);
    return () => {
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDrop);
      document.removeEventListener("dragend", stop);
      document.removeEventListener("pointermove", stop);
    };
  }, [isDragging]);

  const closedBranchId =
    overId && over && !open.has(overId) ? overId : undefined;
  const showBranch = useRef(show);
  useEffect(() => {
    showBranch.current = show;
  });
  useEffect(() => {
    if (!closedBranchId) return;
    const timer = setTimeout(
      () => showBranch.current(closedBranchId),
      OPEN_BRANCH_MS,
    );
    return () => clearTimeout(timer);
  }, [closedBranchId]);

  return {
    draggedId: topic?.id,
    isDragging,
    /** The row that would receive the topic. */
    targetId: over && canDropOn(over) ? over.id : undefined,
    onDragStart: (event: ReactDragEvent, id: string) => {
      event.dataTransfer.clearData();
      // Firefox needs some data. Plain text cannot be opened as a link.
      const title = topics.find((topic) => topic.id === id)?.title ?? "";
      event.dataTransfer.setData("text/plain", title);
      event.dataTransfer.effectAllowed = "move";
      if (blankImage.current) {
        event.dataTransfer.setDragImage(blankImage.current, 0, 0);
      }
      const start = { x: event.clientX, y: event.clientY };
      // Chrome cancels the drag if the page changes during this event.
      setTimeout(() => setDrag({ id, start }));
    },
    label: topic && drag && (
      <DraggedTopic
        topic={topic}
        start={drag.start}
        text={
          hasLinks ? "Remove its prerequisite links first" : describe(over)
        }
      />
    ),
  };
}

function describe(place: Destination | undefined) {
  if (!place) return "Drop it on another topic";
  if (place.problem === "current") return "Already here";
  if (place.problem === "too-deep") return "Topics can be three levels deep";
  return place.id === null
    ? "Move to the top level"
    : `Move into ${place.title}`;
}

/** Follows the pointer. It moves itself, so the explorer is not drawn again. */
function DraggedTopic({
  topic,
  start,
  text,
}: {
  topic: Topic;
  start: Point;
  text: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function follow({ clientX, clientY }: { clientX: number; clientY: number }) {
      if (!box.current) return;
      box.current.style.translate = `${clientX + 14}px ${clientY + 10}px`;
    }
    follow({ clientX: start.x, clientY: start.y });
    document.addEventListener("dragover", follow);
    return () => document.removeEventListener("dragover", follow);
  }, [start]);
  return (
    <div
      ref={box}
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-30 flex max-w-80 items-center gap-2.5 rounded-lg border border-edge bg-raised px-3 py-2.5 text-sm"
    >
      {isLeaf(topic) && <StatusIcon status={topic.status} />}
      <div className="min-w-0">
        <p className="truncate font-semibold">{topic.title}</p>
        <p className="truncate text-sub">{text}</p>
      </div>
    </div>
  );
}
