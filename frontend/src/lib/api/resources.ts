import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ignoreCode, isUnconfirmed } from "./errors";
import { request } from "./request";
import { reloadList } from "./roadmaps";
import type { components } from "./schema";

export type Resource = components["schemas"]["Resource"];
type NewResource = components["schemas"]["ResourceCreate"];
type ResourceChanges = components["schemas"]["ResourceUpdate"];

/** Not part of the roadmap's key, so changing a status does not reload these. */
const resourcesKey = (topicId: string) => ["topic", topicId, "resources"];

/** A topic's links, oldest first. */
export function useResources(topicId: string) {
  return useQuery({
    queryKey: resourcesKey(topicId),
    queryFn: ({ signal }) =>
      request("get", "/topics/{topic_id}/resources", {
        params: { topic_id: topicId },
        signal,
      }),
  });
}

/*
 * Also after a failure: the change may have been saved before the connection
 * dropped. A dialog stays busy until the new list is here, unless there is no
 * connection to wait for.
 */
function reloadAfterChange(client: QueryClient, topicId: string) {
  return (_data: unknown, error: Error | null) => {
    reloadList(client);
    const reloaded = client.invalidateQueries({ queryKey: resourcesKey(topicId) });
    return isUnconfirmed(error) ? undefined : reloaded;
  };
}

export function useAddResource(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (resource: NewResource) =>
      request("post", "/topics/{topic_id}/resources", {
        params: { topic_id: topicId },
        body: resource,
      }),
    onSettled: reloadAfterChange(client, topicId),
  });
}

/** Send only what changed, so an edit from another tab is not overwritten. */
export function useEditResource({ id, topic_id }: Resource) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (changes: ResourceChanges) =>
      request("patch", "/resources/{resource_id}", {
        params: { resource_id: id },
        body: changes,
      }),
    onSettled: reloadAfterChange(client, topic_id),
  });
}

export function useDeleteResource({ id, topic_id }: Resource) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      ignoreCode(
        "NOT_FOUND",
        request("delete", "/resources/{resource_id}", {
          params: { resource_id: id },
        }),
      ),
    onSettled: reloadAfterChange(client, topic_id),
  });
}
