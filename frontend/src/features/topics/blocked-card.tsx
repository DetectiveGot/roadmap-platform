import { Lock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShowMoreList } from "@/components/show-more-list";
import { type Topic, useAvailability } from "@/lib/api/topics";
import { LoadingLines, textActionStyles } from "./details-section";
import { hasIcons, TopicLink } from "./topic-link";

/** What to finish before this topic. Show it only for a blocked topic. */
export function BlockedCard({ topic, topics }: { topic: Topic; topics: Topic[] }) {
  const roadmapId = topic.roadmap_id;
  const { data, error, refetch } = useAvailability(roadmapId, topic.id);
  const [first, ...others] = data?.unmet_prerequisites ?? [];

  if (error && !data) {
    return (
      <Card title="Blocked">
        <p className="text-sm text-sub">
          We couldn’t load what this topic needs. You can study here anyway.
        </p>
        <button type="button" className={textActionStyles} onClick={() => refetch()}>
          Try again
        </button>
      </Card>
    );
  }
  // Also empty for a moment when the topic was blocked just now.
  if (!first) {
    return (
      <Card title="Blocked">
        <LoadingLines label="Loading what this topic needs…" />
      </Card>
    );
  }
  if (others.length === 0) {
    return (
      <Card title={`Blocked by ${first.title}`}>
        <p className="text-sm text-sub">
          Finish it first. You can study here anyway.
        </p>
        <Link
          href={`/roadmaps/${roadmapId}/topics/${first.id}`}
          className={textActionStyles}
        >
          Open {first.title}
        </Link>
      </Card>
    );
  }
  const progress = new Map(topics.map((item) => [item.id, item.progress]));
  const unfinished = [first, ...others].map((item) => ({
    ...item,
    progress: progress.get(item.id) ?? 0,
  }));
  return (
    <Card title={`Blocked by ${unfinished.length} topics`}>
      <p className="text-sm text-sub">
        Finish these first. You can study here anyway.
      </p>
      <ShowMoreList
        items={unfinished}
        firstCount={5}
        buttonClassName="px-0 text-link"
        renderItem={(item) => (
          <TopicLink
            key={item.id}
            roadmapId={roadmapId}
            topic={item}
            indent={hasIcons(unfinished)}
          />
        )}
      />
    </Card>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby="blocked"
      className="flex flex-col gap-2 rounded-lg bg-raised p-4 wrap-anywhere"
    >
      <h2 id="blocked" className="flex gap-2 text-sm font-semibold">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
        {title}
      </h2>
      {children}
    </section>
  );
}
