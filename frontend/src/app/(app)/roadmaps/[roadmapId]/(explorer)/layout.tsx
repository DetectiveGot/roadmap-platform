"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { ExplorerFrame } from "@/features/topics/explorer-frame";
import { TopBar } from "../../../top-bar";

export default function ExplorerLayout({ children }: { children: ReactNode }) {
  const { roadmapId, topicId } = useParams<{
    roadmapId: string;
    topicId?: string;
  }>();
  return (
    <ExplorerFrame
      roadmapId={roadmapId}
      selectedId={topicId}
      topBar={<TopBar />}
    >
      {children}
    </ExplorerFrame>
  );
}
