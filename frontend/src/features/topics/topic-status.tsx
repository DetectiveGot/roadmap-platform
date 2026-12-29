import { ChevronDown, CircleAlert } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button, buttonStyles } from "@/components/button";
import {
  Menu,
  MenuChoice,
  MenuChoices,
  MenuContent,
  MenuTrigger,
} from "@/components/menu";
import { ProgressBar } from "@/components/progress-bar";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import { errorMessage, isUnconfirmed } from "@/lib/api/errors";
import {
  type LearningStatus,
  type Topic,
  useChangeStatus,
} from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { countStatuses, descendantsOf, isLeaf } from "@/lib/topic-tree";
import { AskAi } from "./ask-ai";
import { TopicMenu } from "./topic-menu";

const CHOICES: LearningStatus[] = [
  "not_started",
  "in_progress",
  "completed",
  "already_known",
  "skipped",
];

/** The row under the title: the status and "Ask AI", or progress, and the "⋯" menu. */
export function TopicStatus({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  return isLeaf(topic) ? (
    <StatusMenu topic={topic}>
      <AskAi topic={topic} topics={topics} />
      <TopicMenu topic={topic} topics={topics} />
    </StatusMenu>
  ) : (
    <div className="flex items-center gap-3 md:gap-4">
      <DerivedProgress topic={topic} topics={topics} />
      <TopicMenu topic={topic} topics={topics} />
    </div>
  );
}

/** Shows and changes the status of a topic without subtopics. */
export function StatusMenu({
  topic,
  children,
}: {
  topic: Topic & { status: LearningStatus };
  /** Shown beside the button. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { mutate, isPending, error, variables } = useChangeStatus(topic);
  // It may have been saved before the connection dropped.
  const failed = error && variables !== topic.status ? variables : undefined;

  function choose(status: LearningStatus) {
    // After a failure the status shown here may be old, so always send it.
    if (status !== topic.status || error) mutate(status);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Menu open={open} onOpenChange={(next) => setOpen(next && !isPending)}>
          {/* Not `disabled`, because that would lose the keyboard focus. */}
          <MenuTrigger
            aria-disabled={isPending}
            aria-label={
              isPending ? undefined : `Status: ${STATUS_LABELS[topic.status]}`
            }
            className={cn(
              buttonStyles({ variant: "secondary" }),
              "h-11 px-3 md:h-10",
              isPending && "cursor-default opacity-50 hover:brightness-100",
            )}
          >
            <StatusIcon status={topic.status} />
            {isPending ? (
              "Saving…"
            ) : (
              <>
                {STATUS_LABELS[topic.status]}
                <ChevronDown aria-hidden className="size-3.5" />
              </>
            )}
          </MenuTrigger>
          <MenuContent align="start" className="sm:w-90">
            <MenuChoices
              aria-label="Status"
              value={topic.status}
              className="flex flex-col gap-0.5"
            >
              {CHOICES.map((status) => (
                <MenuChoice
                  key={status}
                  value={status}
                  closes
                  className={cn(status === "skipped" && "h-auto min-h-15 py-2")}
                  onChoose={() => choose(status)}
                >
                  <span className="flex items-center gap-2.5">
                    <StatusIcon status={status} />
                    <span className="flex flex-col">
                      {STATUS_LABELS[status]}
                      {status === "skipped" && (
                        <span className="text-sm font-normal text-muted">
                          Unblocks later topics, adds no progress
                        </span>
                      )}
                    </span>
                  </span>
                </MenuChoice>
              ))}
            </MenuChoices>
          </MenuContent>
        </Menu>
        {children}
      </div>
      {failed && !isPending && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg bg-raised py-2 pr-2 pl-3.5 text-sm"
        >
          <CircleAlert aria-hidden className="size-4 shrink-0 text-danger" />
          <p className="flex-1 text-sub">
            {isUnconfirmed(error)
              ? "We couldn’t confirm your status change. Check your connection, then try again."
              : errorMessage(error)}
          </p>
          <Button
            variant="secondary"
            className="h-11 shrink-0 px-2 text-link md:h-10"
            onClick={() => mutate(failed)}
          >
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

/** A topic with subtopics has no status of its own. */
function DerivedProgress({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  const inside = descendantsOf(topics, topic.id);
  const { completed, already_known } = countStatuses(inside);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-initial">
      <ProgressBar
        progress={topic.progress}
        className="min-w-0 flex-1 md:w-50 md:flex-initial"
      />
      <span className="font-semibold">{formatPercent(topic.progress)}</span>
      <span className="shrink-0 text-sm text-sub">
        {completed + already_known} of {inside.filter(isLeaf).length} learned
      </span>
    </div>
  );
}
