import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Dependency, Topic } from "@/lib/api/topics";

/**
 * Topics and links arrive separately, so for a moment they may not match: a link
 * can name a topic that is gone or was moved. The graph leaves such a link out,
 * and this loads both again. Returns `true` if they still do not match.
 */
export function useMismatch(
  topics: Topic[] | undefined,
  links: Dependency[] | undefined,
  reload: () => Promise<unknown>,
) {
  const [reloaded, setReloaded] = useState(false);
  const mismatched = useMemo(
    () => Boolean(topics && links && hasMismatch(topics, links)),
    [topics, links],
  );
  const reloadBoth = useEffectEvent(reload);
  // Once each time they stop matching, never in a loop.
  useEffect(() => {
    if (!mismatched) return;
    let left = false;
    void reloadBoth().then(() => {
      if (!left) setReloaded(true);
    });
    return () => {
      left = true;
      setReloaded(false);
    };
  }, [mismatched]);
  return mismatched && reloaded;
}

function hasMismatch(topics: Topic[], links: Dependency[]) {
  const parents = new Map(topics.map(({ id, parent_id }) => [id, parent_id]));
  return links.some(({ prerequisite_id, dependent_id }) => {
    const parent = parents.get(prerequisite_id);
    return parent === undefined || parent !== parents.get(dependent_id);
  });
}
