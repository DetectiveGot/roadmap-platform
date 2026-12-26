import type { CSSProperties } from "react";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { LearningStatus, Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { countStatuses, statusesByGroup } from "@/lib/topic-tree";

/** Above this, one block per topic is too thin to see on a phone. */
const MAX_BLOCKS = 40;

const STATUSES: LearningStatus[] = [
  "completed",
  "already_known",
  "in_progress",
  "skipped",
  "not_started",
];

const BLOCK_STYLES: Record<LearningStatus, string> = {
  completed: "bg-done",
  already_known: "bg-done",
  in_progress: "border-[1.5px] border-brand",
  skipped: "border-[1.5px] border-edge",
  not_started: "bg-track",
};

export function RoadmapProgress({
  progress,
  topics,
}: {
  progress: number;
  topics: Topic[];
}) {
  const counts = countStatuses(topics);
  const learned = counts.completed + counts.already_known;
  const total = STATUSES.reduce((sum, status) => sum + counts[status], 0);
  return (
    <section aria-label="Progress" className="flex flex-col gap-3 md:gap-4">
      <p className="flex items-baseline gap-2.5 text-sub md:gap-3">
        <span className="text-2xl font-semibold text-fg md:text-3xl">
          {formatPercent(progress)}
        </span>
        {learned} of {total} {total === 1 ? "topic" : "topics"} learned
      </p>
      {total > MAX_BLOCKS ? (
        <StatusBar counts={counts} learned={learned} />
      ) : (
        <TopicBlocks topics={topics} />
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-sub md:gap-x-6">
        {STATUSES.map((status) => (
          <li key={status} className="flex items-center gap-1.5 md:gap-2">
            <StatusIcon status={status} />
            {counts[status]} {STATUS_LABELS[status]}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One block per topic. The counts below say the same as text. */
function TopicBlocks({ topics }: { topics: Topic[] }) {
  const groups = statusesByGroup(topics);
  // With many groups, full-size gaps would leave no room for the blocks.
  const gapLimit = { "--gap-limit": `${30 / groups.length}%` } as CSSProperties;
  return (
    <div
      aria-hidden
      className="flex h-4 gap-[min(--spacing(2),var(--gap-limit))] md:gap-[min(--spacing(3),var(--gap-limit))]"
      style={gapLimit}
    >
      {groups.map((statuses, group) => (
        <div
          key={group}
          className="flex gap-0.5 md:gap-1"
          style={{ flex: statuses.length }}
        >
          {statuses.map((status, index) => (
            <div
              key={index}
              className={cn("flex-1 rounded-sm", BLOCK_STYLES[status])}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** One part per status, for roadmaps with many topics. */
function StatusBar({
  counts,
  learned,
}: {
  counts: Record<LearningStatus, number>;
  learned: number;
}) {
  const parts = [
    { status: "completed", count: learned },
    { status: "in_progress", count: counts.in_progress },
    { status: "skipped", count: counts.skipped },
    { status: "not_started", count: counts.not_started },
  ] as const;
  return (
    <div aria-hidden className="flex h-4 gap-1">
      {parts.map(
        ({ status, count }) =>
          count > 0 && (
            <div
              key={status}
              className={cn("min-w-1 rounded-sm", BLOCK_STYLES[status])}
              style={{ flex: count }}
            />
          ),
      )}
    </div>
  );
}
