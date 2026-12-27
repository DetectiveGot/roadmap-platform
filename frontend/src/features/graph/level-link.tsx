import Link from "next/link";
import { type ComponentProps, createContext, type RefObject, useContext } from "react";

/**
 * The card that should get the keyboard focus once it is drawn: a topic's ID, or
 * "first" for wherever Tab would enter the graph.
 */
export const FocusRequest = createContext<RefObject<string | null>>({
  current: null,
});

/** Opens another level of the graph. `groupId` is `null` for the top level. */
export function LevelLink({
  roadmapId,
  groupId,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  roadmapId: string;
  groupId: string | null;
}) {
  const requestRef = useContext(FocusRequest);
  return (
    <Link
      {...props}
      href={`/roadmaps/${roadmapId}/graph${groupId === null ? "" : `?group=${groupId}`}`}
      // This link disappears with its level, so the keyboard needs a new place.
      onNavigate={() => {
        requestRef.current = "first";
      }}
    />
  );
}
