"use client";

import { createContext, type ReactNode, useContext, useState } from "react";
import { useTopics } from "@/lib/api/topics";
import { ancestorsOf, readyToStudy } from "@/lib/topic-tree";

const OpenBranchesContext = createContext<{
  open: ReadonlySet<string>;
  toggle: (id: string) => void;
  /** Opens this topic and every branch above it. */
  show: (id: string) => void;
} | null>(null);

export function useOpenBranches() {
  const branches = useContext(OpenBranchesContext);
  if (!branches) {
    throw new Error("useOpenBranches needs an OpenBranchesProvider around it.");
  }
  return branches;
}

/**
 * Remembers which branches of the explorer are open. It sits above the explorer
 * so they survive hiding it and visiting the graph.
 */
export function OpenBranchesProvider({
  roadmapId,
  selectedId,
  isExplorerPage = true,
  children,
}: {
  roadmapId: string;
  selectedId: string | undefined;
  /** False on the graph, so returning from it leaves the branches alone. */
  isExplorerPage?: boolean;
  children: ReactNode;
}) {
  const { data: topics } = useTopics(roadmapId);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [shownFor, setShownFor] = useState<string | null>(null);

  // Runs once per page visited, so a branch the user closes stays closed. React
  // allows setting state here, and it avoids first drawing the branch closed.
  const page = selectedId ?? "overview";
  if (topics && isExplorerPage && page !== shownFor) {
    const isFirstPage = shownFor === null;
    const target =
      selectedId ?? (isFirstPage ? readyToStudy(topics)[0]?.id : undefined);
    setShownFor(page);
    if (target) {
      const ancestors = ancestorsOf(topics, target).map(({ id }) => id);
      setOpen(new Set([...open, ...ancestors]));
    }
  }

  function toggle(id: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function show(id: string) {
    const branches = [id, ...ancestorsOf(topics ?? [], id).map((t) => t.id)];
    setOpen((current) => new Set([...current, ...branches]));
  }

  return (
    <OpenBranchesContext value={{ open, toggle, show }}>
      {children}
    </OpenBranchesContext>
  );
}
