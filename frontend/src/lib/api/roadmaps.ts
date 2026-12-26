import { useQuery } from "@tanstack/react-query";
import { request } from "./request";
import type { components } from "./schema";

export type Roadmap = components["schemas"]["Roadmap"];

/** The user's roadmaps, most recently active first. */
export function useRoadmaps() {
  return useQuery({
    queryKey: ["roadmaps"],
    queryFn: ({ signal }) => request("get", "/roadmaps", { signal }),
  });
}
