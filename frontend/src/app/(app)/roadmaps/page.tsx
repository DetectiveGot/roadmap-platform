import { RoadmapList } from "@/features/roadmaps/roadmap-list";
import { TopBar } from "../top-bar";

export default function RoadmapsPage() {
  return (
    <>
      <TopBar />
      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 sm:gap-6 sm:py-10">
        <RoadmapList />
      </main>
    </>
  );
}
