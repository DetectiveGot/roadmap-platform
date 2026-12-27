import { ChevronLeft, X } from "lucide-react";
import Link from "next/link";
import { Dialog as RadixDialog } from "radix-ui";
import { type ReactNode, useId } from "react";
import { buttonStyles } from "@/components/button";
import { StatusIcon } from "@/components/status-icon";
import type { Dependency, Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { linkedTopics } from "@/lib/prerequisites";
import { isLeaf } from "@/lib/topic-tree";
import { LevelLink } from "./level-link";
import { describeProgress } from "./topic-card";

type DetailsProps = {
  topic: Topic;
  topics: Topic[];
  links: Dependency[];
  /** The status menu, or `null` for a topic with subtopics. */
  statusMenu: ReactNode;
  /** `null` if the topic is not blocked. */
  blockedCard: ReactNode;
};

/** The selected topic, beside the graph. */
export function DetailsPanel({
  onClose,
  ...props
}: DetailsProps & { onClose: () => void }) {
  return (
    <aside
      aria-label="Topic details"
      className="flex w-87 shrink-0 flex-col gap-7 overflow-y-auto border-l border-outline bg-panel p-6"
    >
      <Details
        {...props}
        heading={
          <div className="flex items-start gap-2">
            <h2 className="min-w-0 flex-1 text-2xl font-semibold wrap-anywhere">
              {props.topic.title}
            </h2>
            <button
              type="button"
              aria-label="Close details"
              className="-mt-1 -mr-3 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md"
              onClick={onClose}
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        }
      />
    </aside>
  );
}

/** On phones the details cover the graph. */
export function DetailsScreen({
  onClose,
  ...props
}: DetailsProps & { onClose: () => void }) {
  return (
    <RadixDialog.Root open onOpenChange={(open) => !open && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-20 flex flex-col gap-6 overflow-y-auto bg-panel px-5 pt-2 pb-6"
        >
          <RadixDialog.Close className="flex h-12 shrink-0 cursor-pointer items-center gap-2 self-start font-semibold">
            <ChevronLeft aria-hidden className="size-4" />
            Back to graph
          </RadixDialog.Close>
          <Details
            {...props}
            heading={
              <RadixDialog.Title className="text-2xl font-semibold wrap-anywhere">
                {props.topic.title}
              </RadixDialog.Title>
            }
          />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

function Details({
  topic,
  topics,
  links,
  statusMenu,
  blockedCard,
  heading,
}: DetailsProps & { heading: ReactNode }) {
  const { prerequisites, neededFor } = linkedTopics(topics, links, topic.id);
  const actionStyles = "h-12 md:h-10";
  return (
    <>
      <div className="flex flex-col gap-3">
        {heading}
        {statusMenu ?? (
          <p className="font-medium text-sub">{describeProgress(topic)}</p>
        )}
        {topic.available && <p className="text-sm font-semibold">Available</p>}
      </div>
      {blockedCard}
      <LinkedTopics title="Prerequisites" topics={prerequisites} />
      <LinkedTopics title="Needed for" topics={neededFor} />
      <div className="flex flex-col gap-2">
        <Link
          href={`/roadmaps/${topic.roadmap_id}/topics/${topic.id}`}
          className={cn(buttonStyles(), actionStyles)}
        >
          Open topic
        </Link>
        {!isLeaf(topic) && (
          <LevelLink
            roadmapId={topic.roadmap_id}
            groupId={topic.id}
            className={cn(buttonStyles({ variant: "secondary" }), actionStyles)}
          >
            Open subtopics
          </LevelLink>
        )}
      </div>
    </>
  );
}

function LinkedTopics({ title, topics }: { title: string; topics: Topic[] }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h3 id={id} className="text-sm font-medium text-muted">
        {title}
      </h3>
      {topics.length === 0 ? (
        <p className="text-sm text-sub">None</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {topics.map((topic) => (
            <li
              key={topic.id}
              className="flex items-center gap-3 py-3 text-sm md:py-2"
            >
              {topic.status && <StatusIcon status={topic.status} />}
              <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                {topic.title}
              </span>
              <span className="shrink-0 text-card-sm text-muted">
                {describeProgress(topic)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
