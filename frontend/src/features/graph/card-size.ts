/** Up to this many topics, a group is small: bigger cards, all shown at once. */
const SMALL_GROUP = 8;

export const isSmallGroup = (topicCount: number) => topicCount <= SMALL_GROUP;

/** Sizes of the cards in pixels, and of the space between two steps. */
const BIG = { width: 248, stepGap: 96 };
const SMALL = { width: 196, stepGap: 68 };
const BIG_PARENT_HEIGHT = 112;
const HEIGHT = 72;

export const cardLayout = (isSmall: boolean) => (isSmall ? BIG : SMALL);

/** Only big cards of topics with subtopics need the extra row. */
export const cardHeight = (isSmall: boolean, hasSubtopics: boolean) =>
  isSmall && hasSubtopics ? BIG_PARENT_HEIGHT : HEIGHT;

export const MAX_ZOOM = 1.5;
/** Any smaller, and the status icons are too small to see. */
export const MIN_ZOOM = 0.25;

/** From this size on, the smallest text on a card can be read. */
export const READABLE_ZOOM = 0.8;

/** How much of a card there is room for: everything, its name, or its icon. */
export type CardDetail = "full" | "name" | "icon";

/** Decided by the size the text would have on the screen. */
export function cardDetail(zoom: number, isSmall: boolean): CardDetail {
  if (zoom >= READABLE_ZOOM) return "full";
  // Names on big cards are drawn larger, so they stay readable for longer.
  return zoom >= (isSmall ? 0.45 : 0.65) ? "name" : "icon";
}
