import {
  Handle,
  type Node,
  type NodeProps,
  NodeToolbar,
  Position,
  useViewportStore,
} from "@xyflow/react";
import { Lock } from "lucide-react";
import { useState } from "react";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { cardDetail } from "./card-size";
import type { Mark } from "./graph-group";

export type TopicCardData = {
  topic: Topic;
  /** In a small group the cards are bigger and say more. */
  isSmallGroup: boolean;
  /** Counts the topics inside it. Only for big cards with subtopics. */
  learned: { count: number; total: number } | null;
  mark?: Mark;
};

export type TopicNode = Node<TopicCardData, "topic">;

/** One topic in the graph. It shows less when zoomed out, to stay readable. */
export function TopicCard({
  data,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps<TopicNode>) {
  return (
    <>
      <CardContent {...data} />
      {/* Invisible points where React Flow attaches the arrows. */}
      <Handle type="source" position={sourcePosition} style={handleStyle} />
      <Handle type="target" position={targetPosition} style={handleStyle} />
    </>
  );
}

// React Flow's own styles win over classes, so these are set directly.
const handleStyle = {
  minWidth: 0,
  minHeight: 0,
  visibility: "hidden",
} as const;

function CardContent(data: TopicCardData) {
  const { isSmallGroup, mark } = data;
  // Only draws again when the answer changes, not on every step of zooming.
  const detail = useViewportStore(({ transform }) =>
    cardDetail(transform[2], isSmallGroup),
  );
  if (detail === "icon") return <IconCard {...data} />;
  if (detail === "name") return <NameCard {...data} />;
  return (
    <>
      {mark && mark !== "selected" && (
        <p className="absolute bottom-full left-0.5 mb-1.5 text-xs font-semibold">
          {mark === "prerequisite" ? "Prerequisite" : "Needed for"}
        </p>
      )}
      {isSmallGroup ? <BigCard {...data} /> : <SmallCard {...data} />}
    </>
  );
}

const cardStyles =
  "flex size-full cursor-pointer rounded-lg border border-outline bg-panel";
const linkedStyles = "border-(length:--graph-line) border-fg";
const markStyles: Record<Mark, string> = {
  selected: "border-(length:--graph-line-selected) border-fg bg-raised",
  prerequisite: linkedStyles,
  neededFor: linkedStyles,
};
/** Text at the top left. Zoomed out, there is only one thing, in the middle. */
const textCardStyles = cn(cardStyles, "flex-col gap-1 px-3.5 py-3");

function BigCard({ topic, learned, mark }: TopicCardData) {
  const { title, available, progress } = topic;
  if (!learned) {
    return (
      <div className={cn(textCardStyles, mark && markStyles[mark])}>
        <div className="flex text-card">
          <Title>{title}</Title>
        </div>
        <div className="flex items-center justify-between gap-2 text-card-sm">
          <Status topic={topic} />
          <Availability available={available} />
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        textCardStyles,
        "px-4 py-3.5",
        available && "bg-raised",
        mark && markStyles[mark],
      )}
    >
      <div className="flex items-center gap-2">
        <Title className={cn(!available && "text-sub")}>{title}</Title>
        <span className={cn("text-sm font-medium", !available && "text-muted")}>
          {formatPercent(progress)}
        </span>
      </div>
      <p className="text-sm text-sub">
        {learned.count} of {learned.total} learned
      </p>
      <div className="flex h-6 items-center text-card-sm">
        <Availability available={available} />
      </div>
    </div>
  );
}

function SmallCard({ topic, mark }: TopicCardData) {
  return (
    <div className={cn(textCardStyles, mark && markStyles[mark])}>
      <div className="flex items-center gap-2 text-card">
        <Title>{topic.title}</Title>
        <BlockedIcon topic={topic} className="size-3.25" />
      </div>
      <div className="flex text-card-sm">
        <Status topic={topic} />
      </div>
    </div>
  );
}

/** Drawn large, because this is only used while everything looks smaller. */
function NameCard({ topic, isSmallGroup, mark }: TopicCardData) {
  return (
    <div
      className={cn(
        cardStyles,
        "items-center gap-2 px-3",
        mark && markStyles[mark],
      )}
    >
      <StatusOrProgressIcon topic={topic} className="size-6" />
      <Title className={isSmallGroup ? "text-2xl" : "text-lg"}>
        {topic.title}
      </Title>
      <BlockedIcon topic={topic} className="size-4.5" />
    </div>
  );
}

/** Pointing at it shows the name at its normal size. */
function IconCard({ topic, mark }: TopicCardData) {
  const [isPointedAt, setPointedAt] = useState(false);
  const state = `${describeProgress(topic)}${topic.available ? "" : " · Blocked"}`;
  return (
    <div
      onPointerEnter={() => setPointedAt(true)}
      onPointerLeave={() => setPointedAt(false)}
      className={cn(
        cardStyles,
        "pointer-events-auto items-center justify-center",
        mark && markStyles[mark],
        // Drawn thicker, because everything looks a lot smaller here.
        mark && "outline-3 outline-fg",
        (isPointedAt || mark === "selected") && "outline-6 outline-fg",
      )}
    >
      <StatusOrProgressIcon topic={topic} className="size-14" />
      <span className="sr-only">{`${topic.title} · ${state}`}</span>
      {isPointedAt && (
        <NodeToolbar
          isVisible
          aria-hidden
          className="pointer-events-none flex max-w-100 rounded-md border border-outline bg-raised px-2.5 py-1.5 text-sm font-medium"
        >
          <span className="truncate">{topic.title}</span>
          <span className="shrink-0 whitespace-pre"> · {state}</span>
        </NodeToolbar>
      )}
    </div>
  );
}

function Title({
  className,
  children,
}: {
  className?: string;
  children: string;
}) {
  return (
    <p className={cn("min-w-0 flex-1 truncate font-semibold", className)}>
      {children}
    </p>
  );
}

/** Its status, or how much is learned if it has subtopics. */
export const describeProgress = ({ status, progress }: Topic) =>
  status ? STATUS_LABELS[status] : `${formatPercent(progress)} learned`;

function Status({ topic }: { topic: Topic }) {
  return (
    <span className="flex items-center gap-1.5 text-sub">
      {topic.status && (
        <StatusIcon status={topic.status} className="size-3.5" />
      )}
      {describeProgress(topic)}
    </span>
  );
}

/** Makes the line 1.5 pixels thick at the small size used on cards. */
const LOCK_STROKE = 2.75;

function Availability({ available }: { available: boolean }) {
  return available ? (
    <span className="font-semibold">Available</span>
  ) : (
    <span className="flex items-center gap-1.5 text-muted">
      <Lock aria-hidden strokeWidth={LOCK_STROKE} className="size-3.25" />
      Blocked
    </span>
  );
}

function BlockedIcon({
  topic,
  className,
}: {
  topic: Topic;
  className: string;
}) {
  if (topic.available) return null;
  return (
    <>
      <Lock
        aria-hidden
        strokeWidth={LOCK_STROKE}
        className={cn("shrink-0 text-muted", className)}
      />
      <span className="sr-only">Blocked</span>
    </>
  );
}

/** A topic with subtopics has no status, so a ring shows how much is learned. */
function StatusOrProgressIcon({
  topic,
  className,
}: {
  topic: Topic;
  className: string;
}) {
  if (topic.status)
    return <StatusIcon status={topic.status} className={className} />;
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      strokeWidth="2.5"
      className={cn("shrink-0 -rotate-90", className)}
    >
      <circle cx="8" cy="8" r="6" className="stroke-track" />
      {topic.progress > 0 && (
        <circle
          cx="8"
          cy="8"
          r="6"
          pathLength="100"
          strokeDasharray={`${topic.progress} 100`}
          className="stroke-done"
        />
      )}
    </svg>
  );
}
