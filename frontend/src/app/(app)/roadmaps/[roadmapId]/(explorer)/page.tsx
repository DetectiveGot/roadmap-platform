import { RoadmapOverview } from "@/features/roadmaps/roadmap-overview";

export default async function OverviewPage({
  params,
}: PageProps<"/roadmaps/[roadmapId]">) {
  const { roadmapId } = await params;
  return <RoadmapOverview roadmapId={roadmapId} />;
}
