import {
  Handle,
  type Node,
  type NodeProps,
  NodeToolbar,
  Position,
  useViewportStore,
} from "@xyflow/react";
import { ChevronRight, Lock } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { isLeaf } from "@/lib/topic-tree";
import { type CardDetail, type CardKind, cardDetail } from "./card-size";
import type { Mark } from "./graph-group";
import { FocusRequest, LevelLink } from "./level-link";

export type TopicCardData = {
  topic: Topic;
  kind: CardKind;
  /** Counts the topics inside it. Not on small cards or without subtopics. */
  learned: { count: number; total: number } | null;
  mark?: Mark;
  /** Tab stops at one card only. The arrow keys move to the others. */
  isTabStop?: boolean;
};

export type TopicNode = Node<TopicCardData, "topic">;

/** One topic in the graph. It shows less when zoomed out, to stay readable. */
export function TopicCard({
  data,
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
}: NodeProps<TopicNode>) {
  const { topic, kind, isTabStop = false } = data;
  // Only draws again when the answer changes, not on every step of zooming.
  const detail = useViewportStore(({ transform }) =>
    cardDetail(transform[2], kind !== "small"),
  );
  const [pointedAt, setPointedAt] = useState<NameSide | null>(null);
  const [focused, setFocused] = useState<NameSide | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const requestRef = useContext(FocusRequest);
  useEffect(() => {
    const request = requestRef.current;
    if (!isTabStop || (request !== topic.id && request !== "first")) return;
    requestRef.current = null;
    button.current?.focus({ preventScroll: true });
  }, [isTabStop, topic.id, requestRef]);

  return (
    <>
      {/* Covers the card. React Flow hears its clicks, and selects the topic. It is
          first, so Tab reaches the card before the link on it. */}
      <button
        ref={button}
        type="button"
        id={cardButtonId(topic.id)}
        tabIndex={isTabStop ? 0 : -1}
        aria-label={describeCard(data)}
        aria-current={data.mark === "selected"}
        onPointerEnter={({ currentTarget }) => setPointedAt(sideFor(currentTarget))}
        onPointerLeave={() => setPointedAt(null)}
        onFocus={({ target }) =>
          setFocused(target.matches(":focus-visible") ? sideFor(target) : null)
        }
        onBlur={() => setFocused(null)}
        className={cn(
          "absolute inset-0 cursor-pointer rounded-lg",
          // Drawn thicker, because everything looks smaller here.
          detail === "name" && "focus-visible:outline-4",
          detail === "icon" &&
            "focus-visible:outline-8 focus-visible:outline-offset-6",
        )}
      />
      <CardContent
        {...data}
        detail={detail}
        nameSide={pointedAt ?? focused}
      />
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

/** The side of a zoomed-out card where its name starts. It grows inwards. */
type NameSide = "start" | "end";
const sideFor = (card: Element): NameSide =>
  card.getBoundingClientRect().x < window.innerWidth / 2 ? "start" : "end";

/** To give a card the keyboard focus from outside the graph. */
export const cardButtonId = (topicId: string) => `card-${topicId}`;

const describeState = (topic: Topic) =>
  `${describeProgress(topic)}${topic.available ? "" : " · Blocked"}`;

/** Everything the card shows, for screen readers. */
function describeCard({ topic, mark }: TopicCardData) {
  const name = `${topic.title} · ${describeState(topic)}`;
  if (!mark || mark === "selected") return name;
  return `${name} · ${MARK_LABELS[mark]}`;
}

const MARK_LABELS = { prerequisite: "Prerequisite", neededFor: "Needed for" };

type ContentProps = TopicCardData & {
  detail: CardDetail;
  /** `null` while the name of a zoomed-out card is not shown. */
  nameSide: NameSide | null;
};

function CardContent({ detail, nameSide, ...data }: ContentProps) {
  const { kind, mark } = data;
  if (detail === "icon") return <IconCard {...data} nameSide={nameSide} />;
  if (detail === "name") return <NameCard {...data} />;
  return (
    <>
      {mark && mark !== "selected" && (
        <p className="absolute bottom-full left-0.5 mb-1.5 text-xs font-semibold">
          {MARK_LABELS[mark]}
        </p>
      )}
      {kind === "phone" && <PhoneCard {...data} />}
      {kind === "big" && <BigCard {...data} />}
      {kind === "small" && <SmallCard {...data} />}
    </>
  );
}

const cardStyles =
  "flex size-full rounded-lg border border-outline bg-panel";
const linkedStyles = "border-(length:--graph-line) border-fg";
const markStyles: Record<Mark, string> = {
  selected: "border-(length:--graph-line-selected) border-fg bg-raised",
  prerequisite: linkedStyles,
  neededFor: linkedStyles,
};
/** Text at the top left. Zoomed out, there is only one thing, in the middle. */
const textCardStyles = cn(cardStyles, "flex-col gap-1 px-3.5 py-3");

function BigCard(data: TopicCardData) {
  const { topic, learned, mark } = data;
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
      <div className="flex h-6 items-center justify-between gap-2 text-card-sm">
        <Availability available={available} />
        <SubtopicsLink {...data} />
      </div>
    </div>
  );
}

/** Has a full row to tap for the subtopics. */
function PhoneCard(data: TopicCardData) {
  const { topic, learned, mark } = data;
  const { title, available, progress } = topic;
  return (
    <div
      className={cn(
        textCardStyles,
        "gap-1.5 px-4 py-3.5",
        learned && "pb-1",
        learned && available && "bg-raised",
        mark && markStyles[mark],
      )}
    >
      <div className="flex items-center gap-2">
        <Title className={cn(learned && !available && "text-sub")}>{title}</Title>
        {learned && (
          <span className="text-sm font-medium">{formatPercent(progress)}</span>
        )}
      </div>
      <div className="flex h-5 items-center justify-between gap-2 text-sm">
        {learned ? (
          <span className="text-sub">
            {learned.count} of {learned.total} learned
          </span>
        ) : (
          <Status topic={topic} />
        )}
        <span className="text-card-sm">
          <Availability available={available} />
        </span>
      </div>
      {learned && <SubtopicsLink {...data} />}
    </div>
  );
}

function SmallCard(data: TopicCardData) {
  const { topic, mark } = data;
  return (
    <div className={cn(textCardStyles, mark && markStyles[mark])}>
      <div className="flex items-center gap-2 text-card">
        <Title>{topic.title}</Title>
        <BlockedIcon topic={topic} className="size-3.25" />
      </div>
      <div className="flex justify-between text-card-sm">
        <Status topic={topic} />
        {!isLeaf(topic) && <SubtopicsLink {...data} />}
      </div>
    </div>
  );
}

const LINK_STYLES: Record<CardKind, string> = {
  big: "-my-2 -mr-2 gap-1.5 py-2 pr-2 pl-3",
  // Small cards only just have room for it beside "100% learned".
  small: "-my-2 -mr-2 gap-1 py-2 pr-2 pl-1 text-xs",
  phone: "h-11 justify-between text-sm",
};

/** Above the button that covers the card, so it can be clicked by itself. */
function SubtopicsLink({ topic, kind, isTabStop }: TopicCardData) {
  return (
    <LevelLink
      roadmapId={topic.roadmap_id}
      groupId={topic.id}
      aria-label={`Subtopics of ${topic.title}`}
      // Reached from its card with Tab. The other cards are not in the way.
      tabIndex={isTabStop ? 0 : -1}
      // Otherwise this would also select the topic.
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "relative z-10 flex items-center rounded-md font-semibold text-link",
        LINK_STYLES[kind],
      )}
    >
      {kind === "phone" ? "Open subtopics" : "Subtopics"}
      <ChevronRight
        aria-hidden
        className={kind === "phone" ? "size-4 text-muted" : "size-3"}
      />
    </LevelLink>
  );
}

/** Drawn large, because this is only used while everything looks smaller. */
function NameCard({ topic, kind, mark }: TopicCardData) {
  return (
    <div
      className={cn(
        cardStyles,
        "items-center gap-2 px-3",
        mark && markStyles[mark],
      )}
    >
      <StatusOrProgressIcon topic={topic} className="size-6" />
      <Title className={kind === "small" ? "text-lg" : "text-2xl"}>
        {topic.title}
      </Title>
      <BlockedIcon topic={topic} className="size-4.5" />
    </div>
  );
}

/** Pointing at it, or reaching it with the keyboard, shows its name. */
function IconCard({
  topic,
  mark,
  nameSide,
}: Omit<ContentProps, "detail">) {
  return (
    <div
      className={cn(
        cardStyles,
        "items-center justify-center",
        mark && markStyles[mark],
        // Drawn thicker, because everything looks a lot smaller here.
        mark && "outline-3 outline-fg",
        (nameSide || mark === "selected") && "outline-6 outline-fg",
      )}
    >
      <StatusOrProgressIcon topic={topic} className="size-14" />
      {nameSide && (
        <NodeToolbar
          isVisible
          align={nameSide}
          aria-hidden
          className="pointer-events-none flex max-w-100 rounded-md border border-outline bg-raised px-2.5 py-1.5 text-sm font-medium"
        >
          <span className="truncate">{topic.title}</span>
          <span className="shrink-0 whitespace-pre"> · {describeState(topic)}</span>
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
    <span className="flex items-center gap-1.5 whitespace-nowrap text-sub">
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
    <Lock
      aria-hidden
      strokeWidth={LOCK_STROKE}
      className={cn("shrink-0 text-muted", className)}
    />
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
