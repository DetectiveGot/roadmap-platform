import {
  type QueryClient,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError, ignoreCode } from "./errors";
import { request } from "./request";
import { reloadList } from "./roadmaps";
import type { components } from "./schema";

export type Note = components["schemas"]["Note"];

/** Not part of the roadmap's key, so changing a status does not reload this. */
const noteKey = (topicId: string) => ["topic", topicId, "note"];

/** A topic's note, or null if it has none yet. */
export function useNote(topicId: string) {
  return useQuery({
    queryKey: noteKey(topicId),
    queryFn: async ({ signal }): Promise<Note | null> => {
      try {
        return await request("get", "/topics/{topic_id}/note", {
          params: { topic_id: topicId },
          signal,
        });
      } catch (error) {
        if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
        throw error;
      }
    },
  });
}

/** Keeps what the backend confirmed, so opening the topic again shows it. */
async function keepNote(client: QueryClient, topicId: string, note: Note | null) {
  // An older load that is still running must not put the old note back.
  await client.cancelQueries({ queryKey: noteKey(topicId) });
  client.setQueryData(noteKey(topicId), note);
}

/*
 * The change may have been saved before the connection dropped, so load the
 * note again the next time it opens. Not now: someone may be writing.
 */
function distrustNote(client: QueryClient, topicId: string) {
  void client.invalidateQueries({
    queryKey: noteKey(topicId),
    refetchType: "none",
  });
}

/** The backend's limit for one request. */
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;

/*
 * Checked here because the backend stops listening halfway through a request
 * that is too large. The browser then reports a lost connection, which would
 * tell the user to try again instead of to make the note shorter.
 */
function assertFits(body: { content: string }) {
  if (new Blob([JSON.stringify(body)]).size > MAX_REQUEST_BYTES) {
    throw new ApiError("PAYLOAD_TOO_LARGE");
  }
}

/** Creates the note or replaces its text. Saving the same text twice is safe. */
export function useSaveNote(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: noteKey(topicId),
    mutationFn: async (content: string) => {
      const body = { content };
      assertFits(body);
      return await request("put", "/topics/{topic_id}/note", {
        params: { topic_id: topicId },
        body,
      });
    },
    onSuccess: (note) => keepNote(client, topicId, note),
    onError: () => distrustNote(client, topicId),
    onSettled: () => reloadList(client),
  });
}

/** Also true for a save that began before the user left and came back. */
export function useIsSavingNote(topicId: string) {
  return useIsMutating({ mutationKey: noteKey(topicId) }) > 0;
}

export function useDeleteNote(topicId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      ignoreCode(
        "NOT_FOUND",
        request("delete", "/topics/{topic_id}/note", {
          params: { topic_id: topicId },
        }),
      ),
    onSuccess: () => keepNote(client, topicId, null),
    onError: () => distrustNote(client, topicId),
    onSettled: () => reloadList(client),
  });
}
