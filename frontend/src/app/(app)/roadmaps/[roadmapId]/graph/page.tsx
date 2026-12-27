"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AccountMenu } from "@/features/auth/account-menu";
import { GraphFrame } from "@/features/graph/graph-frame";
import {
  AddFirstTopicButton,
  TopicActionsProvider,
} from "@/features/topics/topic-actions";
import { TopBar } from "../../../top-bar";

export default function GraphPage() {
  const { roadmapId } = useParams<{ roadmapId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const address = { topic: search.get("topic"), group: search.get("group") };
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
      />
    </TopicActionsProvider>
  );
}
