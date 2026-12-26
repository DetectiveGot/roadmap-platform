import { Ellipsis } from "lucide-react";
import { useRef } from "react";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";
import type { Roadmap } from "@/lib/api/roadmaps";
import { cn } from "@/lib/cn";

export type RoadmapActions = {
  onEdit: (roadmap: Roadmap) => void;
  onDelete: (roadmap: Roadmap) => void;
};

/** The "⋯" button. The dialogs belong to the screen, which opens them. */
export function RoadmapMenu({
  roadmap,
  className,
  onEdit,
  onDelete,
}: { roadmap: Roadmap; className?: string } & RoadmapActions) {
  const chosen = useRef<((roadmap: Roadmap) => void) | null>(null);
  return (
    <Menu>
      {/* The negative margin keeps the large tap area from taking up space. */}
      <MenuTrigger
        aria-label={`Actions for ${roadmap.title}`}
        className={cn(
          "relative -m-3 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md -outline-offset-4",
          className,
        )}
      >
        <Ellipsis aria-hidden className="size-5 sm:size-4" />
      </MenuTrigger>
      <MenuContent
        className="sm:w-70"
        onClosed={() => {
          chosen.current?.(roadmap);
          chosen.current = null;
        }}
      >
        <MenuItem onSelect={() => (chosen.current = onEdit)}>
          Edit roadmap
        </MenuItem>
        <MenuItem
          className="text-danger"
          onSelect={() => (chosen.current = onDelete)}
        >
          Delete roadmap
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
