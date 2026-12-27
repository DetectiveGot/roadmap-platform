import "@xyflow/react/dist/base.css";
import {
  Background,
  type Edge,
  Position,
  ReactFlow,
  type ReactFlowInstance,
  useReactFlow,
  useViewportStore,
} from "@xyflow/react";
import { Minus, Plus } from "lucide-react";
import {
  type KeyboardEvent,
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Topic } from "@/lib/api/topics";
import { cn } from "@/lib/cn";
import { useIsPhone } from "@/lib/phone";
import { countStatuses, descendantsOf, isLeaf } from "@/lib/topic-tree";
import type { ArrangeInput, Arrangement } from "./arrange";
import { firstCard, isArrowKey, nextCard, type PlacedCard } from "./card-keys";
import {
  CARD_SIZES,
  type CardKind,
  cardKind,
  MAX_ZOOM,
  MIN_ZOOM,
} from "./card-size";
import { type GraphGroup, markTopics } from "./graph-group";
import { GraphProblem, LoadingGraph } from "./graph-messages";
import { FocusRequest } from "./level-link";
import { TopicCard, type TopicNode } from "./topic-card";
import { useArrangement } from "./use-arrangement";
import { openingView, type Screen, viewShowing, wholeView } from "./view";

// React Flow needs the same object every time.
const nodeTypes = { topic: TopicCard };

/** On phones the bars are above the graph instead of on top of it. */
const DESKTOP_MARGIN = { top: 88, right: 40, bottom: 80, left: 40 };
/** The message about a blocked group takes up more space at the top. */
const BLOCKED_MARGIN = { ...DESKTOP_MARGIN, top: 140 };
const PHONE_MARGIN = { top: 20, right: 20, bottom: 88, left: 20 };

/** One group of topics, with arrows from each topic to the ones that need it. */
export function GraphCanvas({
  roadmapId,
  group,
  topics,
  onSelect,
}: {
  roadmapId: string;
  group: GraphGroup;
  /** Every topic in the roadmap, to count what is inside each card. */
  topics: Topic[];
  onSelect: (topicId: string) => void;
}) {
  const isPhone = useIsPhone();
  const kind = cardKind(group.topics.length, isPhone);
  const { width, height, parentHeight, stepGap } = CARD_SIZES[kind];
  const input: ArrangeInput = {
    cards: group.topics.map((topic) => ({
      id: topic.id,
      width,
      height: isLeaf(topic) ? height : parentHeight,
    })),
    arrows: group.links.map((link) => [link.prerequisite_id, link.dependent_id]),
    direction: kind === "phone" ? "down" : "right",
    stepGap,
  };
  const arrangement = useArrangement(input);

  if (arrangement.data) {
    return (
      <ArrangedGraph
        input={input}
        arrangement={arrangement.data}
        kind={kind}
        isPhone={isPhone}
        group={group}
        topics={topics}
        onSelect={onSelect}
      />
    );
  }
  if (arrangement.isError && !arrangement.isFetching) {
    return (
      <GraphProblem
        roadmapId={roadmapId}
        selectedId={group.selected?.id}
        onRetry={() => void arrangement.refetch()}
      />
    );
  }
  return <LoadingGraph />;
}

function ArrangedGraph({
  input,
  arrangement,
  kind,
  isPhone,
  group,
  topics,
  onSelect,
}: {
  input: ArrangeInput;
  arrangement: Arrangement;
  kind: CardKind;
  isPhone: boolean;
  group: GraphGroup;
  topics: Topic[];
  onSelect: (topicId: string) => void;
}) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const flow = useRef<ReactFlowInstance<TopicNode, Edge> | null>(null);
  const requestRef = useContext(FocusRequest);
  const isSmall = kind !== "small";
  const { direction } = input;
  const nodes = useMemo(
    () => toNodes(group.topics, topics, arrangement, kind),
    [group.topics, topics, arrangement, kind],
  );
  const edges = useMemo(() => toEdges(group.links), [group.links]);
  const selectedId = group.selected?.id;
  const cards = useMemo(
    () =>
      input.cards.map((card) => ({ ...card, ...arrangement.positions[card.id] })),
    [input.cards, arrangement],
  );
  // The last card used. Tab comes back to it.
  const [lastId, setLastId] = useState<string | null>(null);
  const tabStop = (
    cards.find(({ id }) => id === lastId) ??
    cards.find(({ id }) => id === selectedId) ??
    firstCard(cards, direction)
  )?.id;
  const marked = useMemo(
    () => markSelection(nodes, edges, group, tabStop),
    [nodes, edges, group, tabStop],
  );
  const screenOf = ({ clientWidth, clientHeight }: HTMLDivElement): Screen => ({
    width: clientWidth,
    height: clientHeight,
    margin: isPhone
      ? PHONE_MARGIN
      : group.parent?.available === false
        ? BLOCKED_MARGIN
        : DESKTOP_MARGIN,
    startsAtTop: kind === "phone",
  });

  function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const { key, target } = event;
    if (!isArrowKey(key) || !tabStop || !isInCard(target)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const next = nextCard(cards, tabStop, key, direction);
    if (!next) return;
    // The card takes the focus itself, because it may not be drawn yet.
    requestRef.current = next.id;
    setLastId(next.id);
  }

  /** Reaching a card with the keyboard brings it onto the screen. */
  function showFocused(target: Element) {
    const id = target.closest<HTMLElement>(".react-flow__node")?.dataset.id;
    const card = cards.find((card) => card.id === id);
    if (!card || !element || !flow.current) return;
    setLastId(card.id);
    if (!target.matches(":focus-visible")) return;
    const { getViewport, setViewport } = flow.current;
    const before = getViewport();
    const after = viewShowing(before, card, screenOf(element));
    if (after.x !== before.x || after.y !== before.y) {
      void setViewport(after, animation());
    }
  }

  return (
    <div
      ref={setElement}
      onKeyDown={moveWithKeys}
      onFocus={({ target }) => showFocused(target)}
      className="size-full [--xy-background-color:var(--color-bg)] [--xy-edge-stroke-width:var(--graph-line)] [--xy-edge-stroke:var(--color-edge)]"
    >
      {/* The first view depends on the size of the screen, so wait for it. */}
      {element && (
        <ReactFlow
          // A new arrangement opens from its own start.
          key={direction}
          aria-label="Dependency graph"
          nodes={marked.nodes}
          edges={marked.edges}
          onInit={(instance) => {
            flow.current = instance;
          }}
          onNodeClick={(_event, { id }) => {
            // Not every browser gives the focus to a button that is clicked.
            setLastId(id);
            onSelect(id);
          }}
          nodeTypes={nodeTypes}
          defaultViewport={openingView(
            arrangement,
            input.cards,
            screenOf(element),
            // On phones, that would make the cards too small to tap.
            { alwaysWhole: kind === "big", selectedId },
          )}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          onlyRenderVisibleElements
          // The graph is only for looking. Links are edited on the topic's page.
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          edgesReconnectable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          selectionKeyCode={null}
          disableKeyboardA11y
          attributionPosition={isPhone ? "bottom-right" : "bottom-center"}
        >
          <Arrowhead id={ARROWHEAD} className="fill-edge" />
          <Arrowhead id={MARKED_ARROWHEAD} className="fill-fg" />
          <KeepInView
            selectedId={selectedId}
            keepMiddle={isSmall}
            getCard={(id) => cards.find((card) => card.id === id)}
            getScreen={() => screenOf(element)}
          />
          <Background gap={24} size={2} color="var(--color-line)" />
          <Controls
            onFit={() => wholeView(arrangement, screenOf(element))}
          />
          <p className="absolute right-4 bottom-4 z-10 rounded-md bg-bg px-2 py-1 text-sm text-muted max-md:hidden">
            {describeGroup(group)}
          </p>
        </ReactFlow>
      )}
    </div>
  );
}

function toNodes(
  members: Topic[],
  topics: Topic[],
  { positions }: Arrangement,
  kind: CardKind,
): TopicNode[] {
  const size = CARD_SIZES[kind];
  const { width } = size;
  return members.map((topic) => {
    const height = isLeaf(topic) ? size.height : size.parentHeight;
    const middle = { x: width / 2, y: height / 2 };
    // Arrows start at one side of a card and end at the opposite side.
    const [start, end] =
      kind !== "phone"
        ? [
            { x: width, y: middle.y, position: Position.Right },
            { x: 0, y: middle.y, position: Position.Left },
          ]
        : [
            { x: middle.x, y: height, position: Position.Bottom },
            { x: middle.x, y: 0, position: Position.Top },
          ];
    return {
      id: topic.id,
      type: "topic",
      position: positions[topic.id],
      width,
      height,
      // Known in advance, so arrows to cards outside the screen are drawn too.
      measured: { width, height },
      sourcePosition: start.position,
      targetPosition: end.position,
      handles: [
        { type: "source", width: 0, height: 0, ...start },
        { type: "target", width: 0, height: 0, ...end },
      ],
      data: {
        topic,
        kind,
        learned:
          kind !== "small" && !isLeaf(topic) ? countLearned(topics, topic) : null,
      },
    };
  });
}

function countLearned(topics: Topic[], topic: Topic) {
  const inside = descendantsOf(topics, topic.id);
  const { completed, already_known } = countStatuses(inside);
  return {
    count: completed + already_known,
    total: inside.filter(isLeaf).length,
  };
}

const isInCard = (target: EventTarget) =>
  target instanceof Element && target.closest(".react-flow__node") !== null;

const toEdges = (links: GraphGroup["links"]): Edge[] =>
  links.map(({ prerequisite_id, dependent_id }) => ({
    id: `${prerequisite_id}>${dependent_id}`,
    source: prerequisite_id,
    target: dependent_id,
    interactionWidth: 0,
    markerEnd: ARROWHEAD,
  }));

/** Other cards and arrows stay the same objects, so they are not drawn again. */
function markSelection(
  nodes: TopicNode[],
  edges: Edge[],
  group: GraphGroup,
  tabStop: string | undefined,
) {
  const marks = markTopics(group);
  const id = group.selected?.id;
  const isLinked = ({ source, target }: Edge) => source === id || target === id;
  return {
    nodes: nodes.map((node) => {
      const mark = marks.get(node.id);
      const isTabStop = node.id === tabStop;
      if (!mark && !isTabStop) return node;
      return {
        ...node,
        data: { ...node.data, mark, isTabStop },
        // React Flow only draws cards outside the screen if they are being
        // dragged. Tab must always find this one.
        dragging: isTabStop,
      };
    }),
    edges: [
      ...edges.filter((edge) => !isLinked(edge)),
      // Last, so they are on top of the others.
      ...edges.filter(isLinked).map((edge) => ({
        ...edge,
        markerEnd: MARKED_ARROWHEAD,
        className:
          "[--xy-edge-stroke-width:var(--graph-line-selected)] [--xy-edge-stroke:var(--color-fg)]",
      })),
    ],
  };
}

/** Keeps the selected card on the screen when the details take up space. */
function KeepInView({
  selectedId,
  keepMiddle,
  getCard,
  getScreen,
}: {
  selectedId: string | undefined;
  /** Moves a small group along, so that it stays in the middle. */
  keepMiddle: boolean;
  getCard: (id: string) => PlacedCard | undefined;
  getScreen: () => Screen;
}) {
  const { getViewport, setViewport } = useReactFlow();
  const lastWidth = useRef<number | null>(null);
  const keepInView = useEffectEvent((id: string | undefined) => {
    const screen = getScreen();
    const change = screen.width - (lastWidth.current ?? screen.width);
    const isFirst = lastWidth.current === null;
    lastWidth.current = screen.width;
    // The first view already shows it.
    if (isFirst) return;
    const before = getViewport();
    const moved = keepMiddle ? { ...before, x: before.x + change / 2 } : before;
    const card = id === undefined ? undefined : getCard(id);
    const after = card ? viewShowing(moved, card, screen) : moved;
    if (after.x !== before.x || after.y !== before.y) {
      void setViewport(after, animation());
    }
  });
  useLayoutEffect(() => keepInView(selectedId), [selectedId]);
  return null;
}

const ARROWHEAD = "graph-arrowhead";
const MARKED_ARROWHEAD = "graph-arrowhead-marked";

/** React Flow's own arrowhead is a thinner shape. */
function Arrowhead({ id, className }: { id: string; className: string }) {
  return (
    <svg aria-hidden className="absolute size-0">
      <marker
        id={id}
        markerUnits="userSpaceOnUse"
        markerWidth="9"
        markerHeight="10"
        refX="9"
        refY="5"
        orient="auto"
      >
        <path d="M0 0 9 5 0 10z" className={className} />
      </marker>
    </svg>
  );
}

/** "3 topics, 2 dependencies" */
export function describeGroup({ topics, links }: GraphGroup) {
  const count = (amount: number, one: string, many: string) =>
    `${amount === 0 ? "no" : amount} ${amount === 1 ? one : many}`;
  return `${count(topics.length, "topic", "topics")}, ${count(links.length, "dependency", "dependencies")}`;
}

function Controls({ onFit }: { onFit: () => ReturnType<typeof wholeView> }) {
  const { zoomIn, zoomOut, setViewport } = useReactFlow();
  const isSmallest = useViewportStore(({ transform }) => transform[2] <= MIN_ZOOM);
  const isLargest = useViewportStore(({ transform }) => transform[2] >= MAX_ZOOM);
  const buttonStyles =
    "flex h-full min-w-11 cursor-pointer items-center justify-center rounded-lg text-sm font-medium aria-disabled:cursor-default aria-disabled:text-muted";
  return (
    <div
      role="group"
      aria-label="Zoom"
      className="absolute bottom-4 left-5 z-10 flex h-12 items-center rounded-lg border border-outline bg-panel md:left-4 md:h-11"
    >
      {/* Not `disabled`, because that would lose the keyboard focus. */}
      <button
        type="button"
        aria-label="Zoom out"
        aria-disabled={isSmallest}
        className={buttonStyles}
        onClick={() => void zoomOut(animation())}
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <button
        type="button"
        className={cn(buttonStyles, "px-1")}
        onClick={() => void setViewport(onFit(), animation())}
      >
        Fit view
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        aria-disabled={isLargest}
        className={buttonStyles}
        onClick={() => void zoomIn(animation())}
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

const animation = () => ({
  duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : 200,
});
