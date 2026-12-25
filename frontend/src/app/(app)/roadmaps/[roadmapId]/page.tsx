import Link from "next/link";

/** Temporary, so that links work. Step 7 replaces it with the overview. */
export default function RoadmapPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 sm:py-10">
      <h1 className="text-2xl font-semibold sm:text-4xl">Roadmap</h1>
      <p className="text-sub">This page isn’t built yet.</p>
      <Link href="/" className="font-semibold text-link">
        Back to My roadmaps
      </Link>
    </main>
  );
}
