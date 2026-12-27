import { useRef } from "react";

export type GraphAddress = {
  topic: string | null;
  group: string | null;
  /** Only used on phones, where the details cover the graph. */
  details: string | null;
};

/**
 * Selecting a topic changes the address, so refresh, Back and links work. This
 * uses the browser's own history, because the page is already loaded.
 */
export function useSelection(roadmapId: string, isPhone: boolean) {
  const openedHere = useRef(false);
  const addressOf = (search: Record<string, string>) => {
    const text = new URLSearchParams(search).toString();
    return `/roadmaps/${roadmapId}/graph${text && `?${text}`}`;
  };
  const replace = (search: Record<string, string>) =>
    window.history.replaceState(null, "", addressOf(search));

  return {
    select(topic: string) {
      // Replaces the current step, so Back does not replay every click.
      replace({ topic });
      if (!isPhone) return;
      // On phones the details are a step of their own, which Back closes.
      window.history.pushState(null, "", addressOf({ topic, details: "open" }));
      openedHere.current = true;
    },
    close(topic: string, parent: string | null) {
      if (!isPhone) replace(parent === null ? {} : { group: parent });
      else if (openedHere.current) window.history.back();
      // After a refresh, the step before this one may be another website.
      else replace({ topic });
    },
  };
}
