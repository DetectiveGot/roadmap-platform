import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { STATUS_LABELS, StatusIcon } from "@/components/status-icon";
import type { LearningStatus } from "@/lib/api/topics";
import { cn } from "@/lib/cn";

const DESCRIPTION =
  "Example roadmap for building a robot. Electronics is completed, so Sensors is ready to start. Following a line is blocked until Sensors is learned. The goal, First robot, comes last.";

/**
 * A picture of a roadmap, not a working graph, so visitors do not download the
 * graph's code. Phones show one path through it, from top to bottom.
 */
export function ExampleRoadmap() {
  return (
    <div role="img" aria-label={DESCRIPTION}>
      <WideRoadmap />
      <TallRoadmap />
    </div>
  );
}

function WideRoadmap() {
  return (
    <div className="flex h-55.5 max-lg:hidden">
      <Column>
        <Card title="Electronics" status="completed" />
        <Card title="Programming" status="already_known" />
      </Column>
      <Arrows
        lines={[
          { from: 36, to: 36 },
          { from: 44, to: 178 },
          { from: 190, to: 190 },
        ]}
      />
      <Column>
        <Card title="Motors" status="in_progress" />
        <Card title="Sensors" mark="ready" />
      </Column>
      <Arrows
        lines={[
          { from: 36, to: 36 },
          { from: 186, to: 186 },
        ]}
      />
      <Column>
        <Card title="Moving around" blocked />
        <Card title="Following a line" blocked />
      </Column>
      <Arrows
        lines={[
          { from: 36, to: 104 },
          { from: 186, to: 118 },
        ]}
      />
      <Column>
        <Card title="First robot" blocked mark="goal" />
      </Column>
    </div>
  );
}

function TallRoadmap() {
  return (
    <div className="flex w-49 flex-col lg:hidden">
      <Card title="Electronics" status="completed" />
      <DownArrow />
      <Card title="Sensors" mark="ready" />
      <DownArrow />
      <Card title="Following a line" blocked />
      <DownArrow />
      <Card title="First robot" blocked mark="goal" />
    </div>
  );
}

function Column({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-49 shrink-0 flex-col justify-around gap-19.5">
      {children}
    </div>
  );
}

const MARKS = {
  ready: { label: "Ready to start", card: "border-fg", text: "text-fg" },
  goal: { label: "Your goal", card: "border-brand", text: "text-brand" },
};

function Card({
  title,
  status = "not_started",
  blocked = false,
  mark,
}: {
  title: string;
  status?: LearningStatus;
  blocked?: boolean;
  mark?: keyof typeof MARKS;
}) {
  return (
    <div
      className={cn(
        "relative flex h-18 flex-col justify-center gap-1 rounded-lg border border-outline bg-panel px-3.5",
        mark && "border-(length:--graph-line)",
        mark && MARKS[mark].card,
      )}
    >
      {mark && (
        <p
          className={cn(
            "absolute text-sm font-medium whitespace-nowrap max-lg:top-1/2 max-lg:left-full max-lg:ml-4 max-lg:-translate-y-1/2 lg:bottom-full lg:left-0 lg:mb-1.5",
            MARKS[mark].text,
          )}
        >
          {MARKS[mark].label}
        </p>
      )}
      <p className="flex items-center justify-between text-card font-semibold">
        {title}
        {blocked && (
          <Lock strokeWidth={2.75} className="size-3.25 text-muted" />
        )}
      </p>
      <p className="flex items-center gap-1.5 text-card-sm text-sub">
        <StatusIcon status={status} className="size-3.5" />
        {STATUS_LABELS[status]}
      </p>
    </div>
  );
}

/** Pixels from the top of the picture. */
type Line = { from: number; to: number };

/** Fills the space between two columns, so the picture fits any width. */
function Arrows({ lines }: { lines: Line[] }) {
  return (
    <div className="relative flex-1">
      <div className="absolute inset-y-0 right-2 left-0">
        <svg
          viewBox="0 0 100 222"
          preserveAspectRatio="none"
          fill="none"
          className="size-full stroke-edge stroke-(length:--graph-line)"
        >
          {lines.map(({ from, to }) => (
            <path
              key={`${from}-${to}`}
              d={`M0 ${from}C50 ${from} 50 ${to} 100 ${to}`}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      {/* Apart from the lines, which stretch. */}
      <svg
        viewBox="0 0 9 222"
        className="absolute inset-y-0 right-0 h-full w-2.25 fill-edge"
      >
        {lines.map(({ from, to }) => (
          <path key={`${from}-${to}`} d={`M0 ${to - 5}L9 ${to}L0 ${to + 5}z`} />
        ))}
      </svg>
    </div>
  );
}

function DownArrow() {
  return (
    <svg viewBox="0 0 10 56" className="h-14 w-2.5 self-center">
      <path d="M5 0V48" className="stroke-edge stroke-(length:--graph-line)" />
      <path d="M0 47L5 56L10 47z" className="fill-edge" />
    </svg>
  );
}
