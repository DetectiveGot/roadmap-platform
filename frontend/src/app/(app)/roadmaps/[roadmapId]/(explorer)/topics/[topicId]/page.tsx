import { TopicPage } from "@/features/topics/topic-page";

export default async function TopicRoute({
  params,
}: PageProps<"/roadmaps/[roadmapId]/topics/[topicId]">) {
  const { roadmapId, topicId } = await params;
  return <TopicPage roadmapId={roadmapId} topicId={topicId} />;
}
