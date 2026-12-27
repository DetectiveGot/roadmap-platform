import { type ReactNode, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/button";
import { cn } from "@/lib/cn";

const MORE = 10;

/** Each item must contain exactly one link. */
export function ShowMoreList<T>({
  items,
  firstCount,
  className,
  buttonClassName,
  renderItem,
}: {
  items: T[];
  firstCount: number;
  className?: string;
  buttonClassName?: string;
  renderItem: (item: T, index: number) => ReactNode;
}) {
  const [count, setCount] = useState(firstCount);
  const list = useRef<HTMLUListElement>(null);

  function showMore() {
    // Draw the new items now, so focus can move to the first one. The button
    // may be gone, and keyboard users continue where the new items start.
    flushSync(() => setCount(count + MORE));
    list.current?.querySelectorAll("a")[count]?.focus();
  }

  return (
    <>
      <ul ref={list} className={className}>
        {items.slice(0, count).map(renderItem)}
      </ul>
      {items.length > count && (
        <div className="flex items-center gap-3.5 pt-1">
          <Button
            variant="secondary"
            className={cn("h-11 md:h-10", buttonClassName)}
            onClick={showMore}
          >
            Show more
          </Button>
          <p className="text-sm text-muted">
            Showing {count} of {items.length}
          </p>
        </div>
      )}
    </>
  );
}
