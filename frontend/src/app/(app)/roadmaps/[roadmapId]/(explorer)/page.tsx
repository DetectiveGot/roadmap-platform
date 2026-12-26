import { RoadmapOverview } from "@/features/roadmaps/roadmap-overview";
import { AddFirstTopicButton } from "@/features/topics/topic-actions";

export default async function OverviewPage({
  params,
}: PageProps<"/roadmaps/[roadmapId]">) {
  const { roadmapId } = await params;
  return (
    <RoadmapOverview
      roadmapId={roadmapId}
      addTopicButton={<AddFirstTopicButton />}
    />
  );
}
