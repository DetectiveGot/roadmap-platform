import { CreateFromList } from "@/features/roadmaps/from-list/create-from-list";
import { TopBar } from "../../top-bar";

export default function FromListPage() {
  return (
    <>
      <TopBar />
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-3 pb-8 sm:gap-6 sm:pt-8 sm:pb-12">
        <CreateFromList />
      </main>
    </>
  );
}
