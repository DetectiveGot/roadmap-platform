import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { textActionStyles } from "./details-section";
import { useTopicActions } from "./topic-actions";
import { describeStatus } from "./topic-link";

/** The topics directly inside this one. */
export function Subtopics({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  const { add } = useTopicActions();
  return (
    <section aria-labelledby="subtopics" className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-4">
        <h2 id="subtopics" className="text-xl font-semibold">
          Subtopics
        </h2>
        <button
          type="button"
          className={cn(textActionStyles, "px-2")}
          onClick={() => add(topic)}
        >
          Add subtopic
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {topics
          .filter(({ parent_id }) => parent_id === topic.id)
          .map((subtopic) => (
            <li
              key={subtopic.id}
              className="relative flex min-h-11 items-center gap-3 py-2"
            >
              {subtopic.status ? (
                <StatusIcon status={subtopic.status} />
              ) : (
                <span className="size-4 shrink-0" />
              )}
              <Link
                href={`/roadmaps/${topic.roadmap_id}/topics/${subtopic.id}`}
                className="min-w-0 flex-1 font-medium wrap-anywhere after:absolute after:inset-0"
              >
                {subtopic.title}
              </Link>
              <span className="shrink-0 text-sm text-muted">
                {describeStatus(subtopic)}
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
            </li>
          ))}
      </ul>
    </section>
  );
}
