"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/button";
import { ErrorMessage } from "@/components/message";
import { useRoadmap } from "@/lib/api/roadmaps";
import { useTopics } from "@/lib/api/topics";
import { useTopicActions } from "./topic-actions";
import { TopicStatus } from "./topic-status";

/** Shown inside `ExplorerFrame`. The rest of step 9 is still to come. */
export function TopicPage({
  roadmapId,
  topicId,
}: {
  roadmapId: string;
  topicId: string;
}) {
  const { data: roadmap } = useRoadmap(roadmapId);
  const { data: topics } = useTopics(roadmapId);
  const { deletingId } = useTopicActions();
  if (!roadmap || !topics) return null;

  const topic = topics.find(({ id }) => id === topicId);
  if (!topic) {
    // Just deleted here, and the overview is about to open.
    if (deletingId === topicId) return null;
    return (
      <div className="p-5 md:p-12">
        <ErrorMessage
          title="This topic isn’t available"
          description="It may have been deleted."
        >
          <Link href={`/roadmaps/${roadmapId}`} className={buttonStyles()}>
            Go to the overview
          </Link>
        </ErrorMessage>
      </div>
    );
  }
  const parent = topics.find(({ id }) => id === topic.parent_id);
  return (
    <div className="flex flex-col gap-5 px-5 py-7 md:px-12 md:py-10">
      <div className="flex flex-col gap-1.5 wrap-anywhere md:gap-2">
        <p className="text-sm text-muted">{(parent ?? roadmap).title}</p>
        <h1
          tabIndex={-1}
          className="text-2xl font-semibold outline-none md:text-4xl"
        >
          {topic.title}
        </h1>
        {topic.description && (
          <p className="whitespace-pre-line text-sub">{topic.description}</p>
        )}
      </div>
      {/* The key drops an old error when another topic opens. */}
      <TopicStatus key={topic.id} topic={topic} topics={topics} />
      <p className="text-sm text-muted">
        Notes, prerequisites and resources aren’t built yet.
      </p>
    </div>
  );
}
