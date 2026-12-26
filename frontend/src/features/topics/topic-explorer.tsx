import { ChevronDown, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import type { DragEvent } from "react";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { groupByParent, isLeaf } from "@/lib/topic-tree";
import { useOpenBranches } from "./open-branches";
import { useTopicActions } from "./topic-actions";
import { useTopicDrag } from "./topic-drag";

// Hiding the overflow clips the screen reader text after a long title, which
// would otherwise make the explorer scroll sideways.
const rowStyles =
  "relative flex h-12 items-center gap-2.5 overflow-hidden rounded-md pr-2 md:h-9 md:text-sm";
/** Covers the whole row, so all of it can be clicked. */
const rowLinkStyles =
  "min-w-0 flex-1 truncate outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-link";
/** One for each of the three levels a roadmap can have. */
const INDENTS = ["pl-2", "pl-8", "pl-14"];
const dropTargetStyles = "outline-2 -outline-offset-2 outline-link";

/**
 * The overview and every topic as a tree of links. With `canDrag`, topics can be
 * dragged onto another one to move them.
 */
export function TopicExplorer({
  roadmapId,
  topics,
  selectedId,
  canDrag = false,
  onNavigate,
}: {
  roadmapId: string;
  topics: Topic[];
  selectedId: string | undefined;
  canDrag?: boolean;
  onNavigate?: () => void;
}) {
  const groups = groupByParent(topics);
  const { movingId } = useTopicActions();
  const drag = useTopicDrag(topics);

  function renderBranch(parentId: string | null, level: number) {
    return (groups.get(parentId) ?? []).map((topic) => (
      <TopicRow
        key={topic.id}
        topic={topic}
        href={`/roadmaps/${roadmapId}/topics/${topic.id}`}
        level={level}
        selected={topic.id === selectedId}
        faded={topic.id === drag.draggedId || topic.id === movingId}
        isDropTarget={topic.id === drag.targetId}
        onDragStart={canDrag ? drag.onDragStart : undefined}
        onNavigate={onNavigate}
      >
        {groups.has(topic.id) && (
          <ul className="flex flex-col gap-0.5">
            {renderBranch(topic.id, level + 1)}
          </ul>
        )}
      </TopicRow>
    ));
  }

  return (
    <nav aria-label="Topics" className="flex flex-col gap-0.5">
      <div
        data-drop-target=""
        className={cn(
          rowStyles,
          "pl-2",
          !selectedId && !drag.isDragging && "bg-raised",
          drag.targetId === null && dropTargetStyles,
        )}
      >
        <Link
          href={`/roadmaps/${roadmapId}`}
          aria-current={selectedId ? undefined : "page"}
          draggable={false}
          onClick={onNavigate}
          className={cn(
            rowLinkStyles,
            selectedId && !drag.isDragging ? "text-sub" : "font-semibold",
          )}
        >
          {drag.isDragging ? "Top level" : "Overview"}
        </Link>
      </div>
      {topics.length > 0 ? (
        <ul className="flex flex-col gap-0.5">{renderBranch(null, 0)}</ul>
      ) : (
        <p className="px-2 py-2 text-sm text-muted">No topics yet</p>
      )}
      {drag.label}
    </nav>
  );
}

function TopicRow({
  topic,
  href,
  level,
  selected,
  faded,
  isDropTarget,
  onDragStart,
  onNavigate,
  children,
}: {
  topic: Topic;
  href: string;
  level: number;
  selected: boolean;
  /** While it is dragged or moving. */
  faded: boolean;
  isDropTarget: boolean;
  onDragStart?: (event: DragEvent, id: string) => void;
  onNavigate?: () => void;
  /** The subtopics, shown while the branch is open. */
  children: React.ReactNode;
}) {
  const { open, toggle } = useOpenBranches();
  const isOpen = open.has(topic.id);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <li className="flex flex-col gap-0.5">
      <div
        data-drop-target={topic.id}
        className={cn(
          rowStyles,
          INDENTS[level],
          selected && "bg-raised",
          faded && "opacity-40",
          isDropTarget && dropTargetStyles,
        )}
      >
        {isLeaf(topic) ? (
          <StatusIcon status={topic.status} />
        ) : (
          // The negative margin keeps the tap area from taking up space.
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={`Subtopics of ${topic.title}`}
            onClick={() => toggle(topic.id)}
            className="relative z-1 -mx-2 flex h-full w-8 shrink-0 cursor-pointer items-center justify-center rounded-md -outline-offset-2 md:w-7.5"
          >
            <Chevron aria-hidden className="size-4 text-muted md:size-3.5" />
          </button>
        )}
        <Link
          href={href}
          title={topic.title}
          aria-current={selected ? "page" : undefined}
          draggable={onDragStart !== undefined}
          onDragStart={(event) => onDragStart?.(event, topic.id)}
          onClick={onNavigate}
          className={cn(
            rowLinkStyles,
            isLeaf(topic) && !selected ? "text-sub" : "font-semibold",
          )}
        >
          {topic.title}
          <span className="sr-only">
            {isLeaf(topic)
              ? `, ${STATUS_LABELS[topic.status]}`
              : `, ${formatPercent(topic.progress)} learned`}
            {!topic.available && ", blocked"}
          </span>
        </Link>
        {!isLeaf(topic) && (
          <span aria-hidden className="text-sm text-muted">
            {formatPercent(topic.progress)}
          </span>
        )}
        {!topic.available && (
          <Lock aria-hidden className="size-3.5 shrink-0 text-muted" />
        )}
      </div>
      {isOpen && children}
    </li>
  );
}

/** Placeholder rows, also shown in the phone sheet. */
export function LoadingTopics() {
  return (
    <div className="flex flex-col gap-0.5">
      {["w-38", "w-48", "w-30", "w-42", "w-36", "w-50"].map((width) => (
        <div key={width} className="flex h-12 items-center pl-2 md:h-9">
          <div className={cn("h-3.5 rounded-md bg-raised", width)} />
        </div>
      ))}
    </div>
  );
}
