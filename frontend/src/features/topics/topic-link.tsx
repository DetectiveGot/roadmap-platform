import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { Topic } from "@/lib/api/topics";
import { formatPercent } from "@/lib/format";

export type LinkedTopic = Pick<Topic, "id" | "title" | "status" | "progress">;

/** Its status, or how much is learned if it has subtopics. */
export const describeStatus = ({ status, progress }: LinkedTopic) =>
  status ? STATUS_LABELS[status] : `${formatPercent(progress)} learned`;

/** Topics with subtopics have no icon, so a list of only those has no indent. */
export const hasIcons = (topics: LinkedTopic[]) =>
  topics.some(({ status }) => status !== null);

/** One topic in a list at the side of the topic's page. */
export function TopicLink({
  roadmapId,
  topic,
  indent,
}: {
  roadmapId: string;
  topic: LinkedTopic;
  /** Lines the title up with others in the list that have an icon. */
  indent: boolean;
}) {
  return (
    <li className="relative flex items-center gap-3 py-2">
      {topic.status ? (
        <StatusIcon status={topic.status} />
      ) : (
        indent && <span className="size-4 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Link
          href={`/roadmaps/${roadmapId}/topics/${topic.id}`}
          className="font-medium wrap-anywhere after:absolute after:inset-0 md:text-sm"
        >
          {topic.title}
        </Link>
        <span className="text-sm text-muted">{describeStatus(topic)}</span>
      </div>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted md:hidden" />
    </li>
  );
}
