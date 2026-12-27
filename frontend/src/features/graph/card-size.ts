/** Up to this many topics, a group is small: bigger cards, all shown at once. */
const SMALL_GROUP = 8;

export const isSmallGroup = (topicCount: number) => topicCount <= SMALL_GROUP;

/** Small groups have big cards. On phones those are easier to tap. */
export type CardKind = "small" | "big" | "phone";

export const cardKind = (topicCount: number, isPhone: boolean): CardKind =>
  !isSmallGroup(topicCount) ? "small" : isPhone ? "phone" : "big";

/**
 * Sizes in pixels. `parentHeight` is for topics with subtopics, and `stepGap` is
 * the space between two steps.
 */
export const CARD_SIZES = {
  small: { width: 196, height: 72, parentHeight: 72, stepGap: 68 },
  big: { width: 248, height: 72, parentHeight: 112, stepGap: 96 },
  phone: { width: 262, height: 80, parentHeight: 120, stepGap: 60 },
};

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
