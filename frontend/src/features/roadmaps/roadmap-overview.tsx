"use client";

import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button, buttonStyles } from "@/components/button";
import { useConfirmation } from "@/components/confirmation";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import { type Roadmap, useRoadmap } from "@/lib/api/roadmaps";
import { type Topic, useAvailability, useTopics } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { blockedTopics, isLeaf, readyToStudy } from "@/lib/topic-tree";
import { DeleteRoadmapDialog, EditRoadmapDialog } from "./roadmap-dialogs";
import { RoadmapMenu } from "./roadmap-menu";
import { RoadmapProgress } from "./roadmap-progress";

/** Shown inside `ExplorerFrame`, which handles loading and errors. */
export function RoadmapOverview({
  roadmapId,
  addTopicButton,
}: {
  roadmapId: string;
  /** Topics are another feature, so the page puts this button in. */
  addTopicButton: ReactNode;
}) {
  const { data: roadmap } = useRoadmap(roadmapId);
  const { data: topics } = useTopics(roadmapId);
  if (!roadmap || !topics) return null;
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-5 py-7 md:gap-10 md:px-12 md:py-12">
      <Summary roadmap={roadmap} />
      {topics.length > 0 ? (
        <>
          <RoadmapProgress progress={roadmap.progress} topics={topics} />
          <NextTopics roadmapId={roadmapId} topics={topics} />
        </>
      ) : (
        <NoTopics addTopicButton={addTopicButton} />
      )}
    </div>
  );
}

function Summary({ roadmap }: { roadmap: Roadmap }) {
  const router = useRouter();
  const confirm = useConfirmation();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const close = () => setDialog(null);
  return (
    <div className="flex flex-col gap-1.5 wrap-anywhere md:gap-2">
      <div className="flex items-start justify-between gap-6">
        <h1
          tabIndex={-1}
          className="min-w-0 text-3xl font-semibold outline-none md:text-5xl"
        >
          {roadmap.title}
        </h1>
        <RoadmapMenu
          roadmap={roadmap}
          className="-mt-1 md:mt-0"
          onEdit={() => setDialog("edit")}
          onDelete={() => setDialog("delete")}
        />
      </div>
      {roadmap.description && (
        <p className="whitespace-pre-line text-sub">{roadmap.description}</p>
      )}
      {dialog === "edit" && (
        <EditRoadmapDialog roadmap={roadmap} onClose={close} />
      )}
      {dialog === "delete" && (
        <DeleteRoadmapDialog
          roadmap={roadmap}
          onClose={close}
          onDeleted={() => {
            confirm(`${roadmap.title} deleted`);
            // Not `push`: Back should not lead to a deleted roadmap.
            router.replace("/");
          }}
        />
      )}
    </div>
  );
}

function NextTopics({
  roadmapId,
  topics,
}: {
  roadmapId: string;
  topics: Topic[];
}) {
  const titles = new Map(topics.map(({ id, title }) => [id, title]));
  const ready = readyToStudy(topics);
  const blocked = blockedTopics(topics);
  if (ready.length === 0 && blocked.length === 0) {
    return <NothingLeft hasSkipped={topics.some(isSkipped)} />;
  }
  return (
    <>
      {ready.length > 0 && (
        <section
          aria-labelledby="ready"
          className="flex flex-col gap-3 md:gap-4"
        >
          <h2 id="ready" className="text-xl font-semibold">
            Ready to study
          </h2>
          <ShowMoreList
            topics={ready}
            firstCount={3}
            className="flex flex-col gap-3 md:gap-4"
            renderTopic={(topic, index) => (
              <ReadyTopic
                key={topic.id}
                topic={topic}
                parentTitle={topic.parent_id && titles.get(topic.parent_id)}
                href={`/roadmaps/${roadmapId}/topics/${topic.id}`}
                isFirst={index === 0}
              />
            )}
          />
        </section>
      )}
      {blocked.length > 0 && (
        <section aria-labelledby="blocked" className="flex flex-col gap-1">
          <h2 id="blocked" className="text-xl font-semibold">
            Blocked for now
          </h2>
          <p className="text-sm text-muted max-md:hidden">
            You can still open these. Their prerequisites come first in your
            plan.
          </p>
          <ShowMoreList
            topics={blocked}
            firstCount={5}
            className="divide-y divide-line"
            renderTopic={(topic) => (
              <BlockedTopic key={topic.id} roadmapId={roadmapId} topic={topic} />
            )}
          />
        </section>
      )}
    </>
  );
}

const MORE = 10;

/** Each item must contain exactly one link. */
function ShowMoreList<T extends Topic>({
  topics,
  firstCount,
  className,
  renderTopic,
}: {
  topics: T[];
  firstCount: number;
  className: string;
  renderTopic: (topic: T, index: number) => ReactNode;
}) {
  const [count, setCount] = useState(firstCount);
  const list = useRef<HTMLUListElement>(null);

  function showMore() {
    // Draw the new items now, so focus can move to the first one. The button
    // may be gone, and keyboard users continue where the new items start.
    flushSync(() => setCount(count + MORE));
    list.current?.querySelectorAll("a")[count]?.focus();
  }

  return (
    <>
      <ul ref={list} className={className}>
        {topics.slice(0, count).map(renderTopic)}
      </ul>
      {topics.length > count && (
        <div className="flex items-center gap-3.5 pt-1">
          <Button variant="secondary" className="h-11 md:h-10" onClick={showMore}>
            Show more
          </Button>
          <p className="text-sm text-muted">
            Showing {count} of {topics.length}
          </p>
        </div>
      )}
    </>
  );
}

function ReadyTopic({
  topic,
  parentTitle,
  href,
  isFirst,
}: {
  topic: ReturnType<typeof readyToStudy>[number];
  parentTitle: string | null | undefined;
  href: string;
  isFirst: boolean;
}) {
  return (
    <li className="flex flex-col gap-4 rounded-lg bg-raised p-4 md:flex-row md:items-center md:p-5">
      <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-4">
        <StatusIcon status={topic.status} className="size-5" />
        <div className="min-w-0">
          <h3 className="text-lg font-semibold wrap-anywhere">{topic.title}</h3>
          <p className="text-sm text-sub wrap-anywhere">
            {STATUS_LABELS[topic.status]}
            {parentTitle ? ` in ${parentTitle}` : ", top level"}
          </p>
        </div>
      </div>
      <Link
        href={href}
        className={cn(
          buttonStyles({ variant: isFirst ? "primary" : "secondary" }),
          "h-11 md:h-10",
        )}
      >
        {topic.status === "in_progress" ? "Continue" : "Start"}
        <span className="sr-only"> {topic.title}</span>
      </Link>
    </li>
  );
}

function BlockedTopic({
  roadmapId,
  topic,
}: {
  roadmapId: string;
  topic: Topic;
}) {
  return (
    <li className="relative flex items-center gap-3 py-2.5 md:gap-4 md:py-3.5">
      <Lock aria-hidden className="size-4 shrink-0 text-muted" />
      <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:justify-between md:gap-4">
        <Link
          href={`/roadmaps/${roadmapId}/topics/${topic.id}`}
          className="font-medium wrap-anywhere after:absolute after:inset-0"
        >
          {topic.title}
        </Link>
        <BlockedReason roadmapId={roadmapId} topicId={topic.id} />
      </div>
      <p className="w-10 shrink-0 text-right text-sm text-muted max-md:hidden">
        {!isLeaf(topic) && (
          <>
            {formatPercent(topic.progress)}
            <span className="sr-only"> learned</span>
          </>
        )}
      </p>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
    </li>
  );
}

function BlockedReason({
  roadmapId,
  topicId,
}: {
  roadmapId: string;
  topicId: string;
}) {
  const { data, error } = useAvailability(roadmapId, topicId);
  if (!data && !error) {
    return (
      <div className="my-0.5 h-4 w-38 rounded-md bg-raised">
        <span className="sr-only">Loading what it needs…</span>
      </div>
    );
  }
  return (
    <p className="text-sm text-sub wrap-anywhere md:text-right">
      {data
        ? describeNeeds(data.unmet_prerequisites.map(({ title }) => title))
        : "Open to see what it needs"}
    </p>
  );
}

/** "Needs A", "Needs A and B", or "Needs A, B and 2 more". */
export function describeNeeds(titles: string[]) {
  const [first, second, ...others] = titles;
  if (!first) return null;
  if (!second) return `Needs ${first}`;
  if (others.length === 0) return `Needs ${first} and ${second}`;
  return `Needs ${first}, ${second} and ${others.length} more`;
}

const isSkipped = (topic: Topic) => topic.status === "skipped";

function NothingLeft({ hasSkipped }: { hasSkipped: boolean }) {
  return (
    <section className="flex flex-col gap-3 md:gap-4">
      <h2 className="text-xl font-semibold">Nothing left to study</h2>
      <p className="text-sub">
        Every topic is completed, already known or skipped.
        {hasSkipped && " Skipped topics keep this roadmap below 100%."}
      </p>
    </section>
  );
}

function NoTopics({ addTopicButton }: { addTopicButton: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-lg bg-raised px-5 py-8 text-center md:py-12">
      <div className="flex max-w-100 flex-col gap-2">
        <h2 className="text-xl font-semibold">Add your first topic</h2>
        <p className="text-sub">
          Start with one thing you want to learn. You can add subtopics and
          prerequisites later.
        </p>
      </div>
      {addTopicButton}
    </div>
  );
}
