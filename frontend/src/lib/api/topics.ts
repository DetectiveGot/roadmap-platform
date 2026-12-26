import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type TextChanges, type TitleText, toBody } from "@/lib/title-text";
import { descendantsOf } from "@/lib/topic-tree";
import { ignoreCode, isUnconfirmed } from "./errors";
import { request } from "./request";
import { reloadList, roadmapKey } from "./roadmaps";
import type { components } from "./schema";

export type Topic = components["schemas"]["Topic"];
export type LearningStatus = components["schemas"]["LearningStatus"];
export type Dependency = components["schemas"]["Dependency"];

const topicsKey = (roadmapId: string) => [...roadmapKey(roadmapId), "topics"];
const dependenciesKey = (roadmapId: string) => [
  ...roadmapKey(roadmapId),
  "dependencies",
];

/** Every topic of a roadmap in one flat list. `parent_id` builds the tree. */
export function useTopics(roadmapId: string) {
  return useQuery({
    queryKey: topicsKey(roadmapId),
    queryFn: ({ signal }) =>
      request("get", "/roadmaps/{roadmap_id}/topics", {
        params: { roadmap_id: roadmapId },
        signal,
      }),
  });
}

/** Why a topic is blocked. This is one request per topic, so ask sparingly. */
export function useAvailability(roadmapId: string, topicId: string) {
  return useQuery({
    queryKey: [...roadmapKey(roadmapId), "availability", topicId],
    queryFn: ({ signal }) =>
      request("get", "/topics/{topic_id}/availability", {
        params: { topic_id: topicId },
        signal,
      }),
  });
}

/** Every prerequisite link in a roadmap. */
export function useDependencies(roadmapId: string) {
  return useQuery({
    queryKey: dependenciesKey(roadmapId),
    queryFn: ({ signal }) =>
      request("get", "/roadmaps/{roadmap_id}/dependencies", {
        params: { roadmap_id: roadmapId },
        signal,
      }),
  });
}

/*
 * One change can affect many topics, so everything in the roadmap loads again.
 * This also happens after a failure: the change may have been saved before the
 * connection dropped, or refused because another tab changed the roadmap.
 */
async function reloadRoadmap(client: QueryClient, roadmapId: string) {
  reloadList(client);
  void client.invalidateQueries({ queryKey: roadmapKey(roadmapId) });
  // Joins the two requests started above, and does not wait for the others.
  await Promise.all(
    [topicsKey(roadmapId), dependenciesKey(roadmapId)].map((queryKey) =>
      client.refetchQueries({ queryKey }, { cancelRefetch: false }),
    ),
  );
}

/**
 * The change counts as finished once the new topics are here, so a dialog closes
 * over an explorer that is already correct. Without a connection there is
 * nothing to wait for.
 */
function useReloadAfterChange(roadmapId: string) {
  const client = useQueryClient();
  return (_data: unknown, error: Error | null) => {
    const reloaded = reloadRoadmap(client, roadmapId);
    return isUnconfirmed(error) ? undefined : reloaded;
  };
}

/** For checking whether an unconfirmed change was saved after all. */
export function useReloadRoadmap(roadmapId: string) {
  const client = useQueryClient();
  return () => void reloadRoadmap(client, roadmapId);
}

export function useCreateTopic(roadmapId: string, parentId: string | null) {
  return useMutation({
    mutationFn: (text: TitleText) =>
      request("post", "/roadmaps/{roadmap_id}/topics", {
        params: { roadmap_id: roadmapId },
        body: { ...toBody(text), parent_id: parentId },
      }),
    onSettled: useReloadAfterChange(roadmapId),
  });
}

/** Send only what changed, so an edit from another tab is not overwritten. */
export function useEditTopic({ id, roadmap_id }: Topic) {
  return useMutation({
    mutationFn: (changes: TextChanges) =>
      request("patch", "/topics/{topic_id}", {
        params: { topic_id: id },
        body: changes,
      }),
    onSettled: useReloadAfterChange(roadmap_id),
  });
}

export function useMoveTopic(roadmapId: string) {
  return useMutation({
    mutationFn: ({ topic, parentId }: { topic: Topic; parentId: string | null }) =>
      request("post", "/topics/{topic_id}/move", {
        params: { topic_id: topic.id },
        body: { parent_id: parentId },
      }),
    onSettled: useReloadAfterChange(roadmapId),
  });
}

export function useDeleteTopic({ id, roadmap_id }: Topic) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      ignoreCode(
        "NOT_FOUND",
        request("delete", "/topics/{topic_id}", { params: { topic_id: id } }),
      ),
    onSuccess: () => {
      client.setQueryData<Topic[]>(topicsKey(roadmap_id), (topics) => {
        if (!topics) return topics;
        const gone = new Set(descendantsOf(topics, id).map((topic) => topic.id));
        return topics.filter((topic) => topic.id !== id && !gone.has(topic.id));
      });
    },
    // Not awaited: the user leaves this page as soon as the topic is deleted.
    onSettled: () => void reloadRoadmap(client, roadmap_id),
  });
}

/** Only for a topic without subtopics. */
export function useChangeStatus({ id, roadmap_id }: Topic) {
  return useMutation({
    mutationFn: (status: LearningStatus) =>
      request("patch", "/topics/{topic_id}/status", {
        params: { topic_id: id },
        body: { status },
      }),
    onSettled: useReloadAfterChange(roadmap_id),
  });
}

/** A link that already exists counts as added: an earlier try may have worked. */
export function useAddDependency(roadmapId: string) {
  return useMutation({
    mutationFn: (link: Pick<Dependency, "prerequisite_id" | "dependent_id">) =>
      ignoreCode(
        "DEPENDENCY_ALREADY_EXISTS",
        request("post", "/roadmaps/{roadmap_id}/dependencies", {
          params: { roadmap_id: roadmapId },
          body: link,
        }),
      ),
    onSettled: useReloadAfterChange(roadmapId),
  });
}

export function useRemoveDependency(roadmapId: string) {
  return useMutation({
    mutationFn: ({ prerequisite_id, dependent_id }: Dependency) =>
      ignoreCode(
        "NOT_FOUND",
        request(
          "delete",
          "/roadmaps/{roadmap_id}/dependencies/{prerequisite_id}/{dependent_id}",
          { params: { roadmap_id: roadmapId, prerequisite_id, dependent_id } },
        ),
      ),
    onSettled: useReloadAfterChange(roadmapId),
  });
}
