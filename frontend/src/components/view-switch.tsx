import Link from "next/link";
import { cn } from "@/lib/cn";

/** Switches a roadmap between the explorer and the graph, keeping the topic. */
export function ViewSwitch({
  current,
  roadmapId,
  selectedId,
}: {
  current: "explorer" | "graph";
  roadmapId: string;
  selectedId: string | undefined;
}) {
  const roadmap = `/roadmaps/${roadmapId}`;
  const views = [
    {
      name: "explorer",
      label: "Explorer",
      href: selectedId ? `${roadmap}/topics/${selectedId}` : roadmap,
    },
    {
      name: "graph",
      label: "Graph",
      href: `${roadmap}/graph${selectedId ? `?topic=${selectedId}` : ""}`,
    },
  ];
  const itemStyles =
    "flex h-9 items-center rounded-md px-3.5 text-sm md:h-8 md:px-4";
  return (
    <nav
      aria-label="View"
      className="flex shrink-0 gap-1 rounded-lg border border-outline bg-panel p-1"
    >
      {views.map(({ name, label, href }) =>
        name === current ? (
          <span
            key={name}
            aria-current="true"
            className={cn(itemStyles, "bg-raised font-semibold")}
          >
            {label}
          </span>
        ) : (
          <Link
            key={name}
            href={href}
            className={cn(itemStyles, "font-medium text-sub")}
          >
            {label}
          </Link>
        ),
      )}
    </nav>
  );
}
