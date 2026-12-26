import { useQuery } from "@tanstack/react-query";
import { request } from "./request";
import { roadmapKey } from "./roadmaps";
import type { components } from "./schema";

export type Topic = components["schemas"]["Topic"];
export type LearningStatus = components["schemas"]["LearningStatus"];

/** Every topic of a roadmap in one flat list. `parent_id` builds the tree. */
export function useTopics(roadmapId: string) {
  return useQuery({
    queryKey: [...roadmapKey(roadmapId), "topics"],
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
