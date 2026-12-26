"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { TopBar } from "../../../top-bar";

/** Temporary, so that links work. Step 11 replaces it with the graph. */
export default function GraphPage() {
  const { roadmapId } = useParams<{ roadmapId: string }>();
  const topicId = useSearchParams().get("topic");
  return (
    <>
      <TopBar />
      <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 sm:py-10">
        <h1 className="text-2xl font-semibold sm:text-4xl">Graph</h1>
        <p className="text-sub">The graph isn’t built yet.</p>
        <Link
          href={`/roadmaps/${roadmapId}${topicId ? `/topics/${topicId}` : ""}`}
          className="font-semibold text-link"
        >
          Back to the explorer
        </Link>
      </main>
    </>
  );
}
