import { RoadmapList } from "@/features/roadmaps/roadmap-list";

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 sm:gap-6 sm:py-10">
      <h1 className="text-2xl font-semibold sm:text-4xl">My roadmaps</h1>
      <RoadmapList />
    </main>
  );
}
