import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { type TextChanges, type TitleText, toBody } from "@/lib/title-text";
import { ApiError } from "./errors";
import { request } from "./request";
import type { components } from "./schema";

export type Roadmap = components["schemas"]["Roadmap"];

const LIST = ["roadmaps"];

/** Starts the key of everything in one roadmap, so all of it can reload at once. */
export const roadmapKey = (id: string) => ["roadmap", id];

/** The user's roadmaps, most recently active first. */
export function useRoadmaps() {
  return useQuery({
    queryKey: LIST,
    queryFn: ({ signal }) => request("get", "/roadmaps", { signal }),
  });
}

export function useRoadmap(id: string) {
  return useQuery({
    queryKey: roadmapKey(id),
    queryFn: ({ signal }) =>
      request("get", "/roadmaps/{roadmap_id}", {
        params: { roadmap_id: id },
        signal,
      }),
  });
}

/*
 * Every change loads the list again, also after a failure: the change may have
 * been saved before the connection dropped. Until the new list arrives, the one
 * on screen is updated with what the backend confirmed.
 */
export function reloadList(client: QueryClient) {
  void client.invalidateQueries({ queryKey: LIST });
}

/** Reloads at once, so an older reload cannot put the old data back. */
function updateList(
  client: QueryClient,
  update: (roadmaps: Roadmap[]) => Roadmap[],
) {
  client.setQueryData<Roadmap[]>(LIST, (roadmaps) => roadmaps && update(roadmaps));
  reloadList(client);
}

const byLatest = (a: Roadmap, b: Roadmap) =>
  Date.parse(b.updated_at) - Date.parse(a.updated_at);

export function useCreateRoadmap() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (text: TitleText) =>
      request("post", "/roadmaps", { body: toBody(text) }),
    onSettled: () => reloadList(client),
  });
}

/**
 * Creates a roadmap with all its topics. `onCreated` runs even if the user has
 * left the page meanwhile.
 */
export function useImportRoadmap(onCreated: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: components["schemas"]["RoadmapImport"]) =>
      request("post", "/roadmaps/import", { body }),
    onSuccess: onCreated,
    onSettled: () => reloadList(client),
  });
}

/** Send only what changed, so an edit from another tab is not overwritten. */
export function useEditRoadmap(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (changes: TextChanges) =>
      request("patch", "/roadmaps/{roadmap_id}", {
        params: { roadmap_id: id },
        body: changes,
      }),
    onSuccess: (saved) => {
      client.setQueryData(roadmapKey(id), saved);
      updateList(client, (roadmaps) =>
        roadmaps
          .map((roadmap) => (roadmap.id === id ? saved : roadmap))
          .sort(byLatest),
      );
    },
    onError: () => reloadList(client),
    // Only the roadmap itself: its topics did not change.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: roadmapKey(id), exact: true });
    },
  });
}

export function useDeleteRoadmap(id: string) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      try {
        await request("delete", "/roadmaps/{roadmap_id}", {
          params: { roadmap_id: id },
        });
      } catch (error) {
        // Already gone, perhaps from an earlier try that lost its connection.
        if (error instanceof ApiError && error.code === "NOT_FOUND") return;
        throw error;
      }
    },
    onSuccess: () => {
      updateList(client, (roadmaps) =>
        roadmaps.filter((roadmap) => roadmap.id !== id),
      );
      client.removeQueries({ queryKey: roadmapKey(id), type: "inactive" });
    },
    onError: () => {
      reloadList(client);
      void client.invalidateQueries({ queryKey: roadmapKey(id) });
    },
  });

  // The roadmap's own page still shows its data until the user has left. Then
  // remove that too, so the Back button cannot show a deleted roadmap.
  const { isSuccess } = remove;
  useEffect(() => {
    if (!isSuccess) return;
    return () => client.removeQueries({ queryKey: roadmapKey(id) });
  }, [client, id, isSuccess]);

  return remove;
}
