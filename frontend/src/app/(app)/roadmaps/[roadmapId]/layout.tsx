"use client";

import { useParams, useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { OpenBranchesProvider } from "@/features/topics/open-branches";

/** Remembers the explorer's open branches while moving inside one roadmap. */
export default function RoadmapLayout({ children }: { children: ReactNode }) {
  const { roadmapId, topicId } = useParams<{
    roadmapId: string;
    topicId?: string;
  }>();
  const segment = useSelectedLayoutSegment();
  return (
    <OpenBranchesProvider
      key={roadmapId}
      roadmapId={roadmapId}
      selectedId={topicId}
      isExplorerPage={segment !== "graph"}
    >
      {children}
    </OpenBranchesProvider>
  );
}
