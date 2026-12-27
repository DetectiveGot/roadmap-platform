"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AccountMenu } from "@/features/auth/account-menu";
import { GraphFrame } from "@/features/graph/graph-frame";
import { BlockedCard } from "@/features/topics/blocked-card";
import {
  AddFirstTopicButton,
  TopicActionsProvider,
} from "@/features/topics/topic-actions";
import { StatusMenu } from "@/features/topics/topic-status";
import { TopBar } from "../../../top-bar";

export default function GraphPage() {
  const { roadmapId } = useParams<{ roadmapId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const address = {
    topic: search.get("topic"),
    group: search.get("group"),
    details: search.get("details"),
  };
  return (
    <TopicActionsProvider
      roadmapId={roadmapId}
      selectedId={address.topic ?? address.group ?? undefined}
      onCheckTopics={() => router.push(`/roadmaps/${roadmapId}`)}
    >
      <GraphFrame
        roadmapId={roadmapId}
        address={address}
        topBar={<TopBar />}
        accountMenu={<AccountMenu />}
        addTopicButton={<AddFirstTopicButton />}
        renderStatusMenu={(topic) => <StatusMenu topic={topic} />}
        renderBlockedCard={(topic, topics) => (
          <BlockedCard topic={topic} topics={topics} />
        )}
      />
    </TopicActionsProvider>
  );
}
