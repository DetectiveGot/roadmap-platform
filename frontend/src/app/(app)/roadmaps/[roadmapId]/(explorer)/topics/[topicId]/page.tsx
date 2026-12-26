"use client";

import { useParams } from "next/navigation";
import { useTopics } from "@/lib/api/topics";

/** Temporary, so that links work. Step 9 replaces it with the topic workspace. */
export default function TopicPage() {
  const { roadmapId, topicId } = useParams<{
    roadmapId: string;
    topicId: string;
  }>();
  const { data: topics } = useTopics(roadmapId);
  const topic = topics?.find(({ id }) => id === topicId);
  return (
    <div className="flex flex-col gap-2 px-5 py-7 md:px-12 md:py-10">
      <h1 className="text-2xl font-semibold wrap-anywhere md:text-4xl">
        {topic?.title ?? "This topic isn’t available"}
      </h1>
      <p className="text-sub">The topic page isn’t built yet.</p>
    </div>
  );
}
