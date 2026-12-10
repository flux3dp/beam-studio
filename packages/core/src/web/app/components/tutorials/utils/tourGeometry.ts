import { match } from 'ts-pattern';

import type { ITutorialDialog } from '@core/interfaces/ITutorial';

export type Rect = { bottom: number; height: number; left: number; right: number; top: number; width: number };
export type Side = NonNullable<ITutorialDialog['placement']>;
export type Size = { height: number; width: number };
export type CardPosition = {
  /** distance from the card's top (left / right cards) or left edge (top / bottom cards) to the arrow tip */
  arrowOffset: number;
  left: number;
  /** the side of the target the card ended up on */
  side: Side;
  top: number;
};

/** the card stays at least this far inside the window */
export const VIEWPORT_MARGIN = 8;
/** the ring is drawn this far outside the measured control */
export const RING_GAP = 4;
export const ARROW_SIZE = 12;

/** between the control and the card: the ring gap, the ring's 2 px stroke, then the arrow */
const CARD_GAP = RING_GAP + 2 + ARROW_SIZE;
/** keeps the arrow off the card's rounded corners */
const ARROW_INSET = ARROW_SIZE + 4;

export const oppositeSide: Record<Side, Side> = { bottom: 'top', left: 'right', right: 'left', top: 'bottom' };

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, Math.max(min, max)));

/** A target that is in the document and has a size: display:none and detached elements measure 0. */
export const isTargetShown = (element: HTMLElement | null): element is HTMLElement => {
  if (!element?.isConnected) return false;

  const { height, width } = element.getBoundingClientRect();

  return width > 0 && height > 0 && window.getComputedStyle(element).visibility !== 'hidden';
};

/** The bounds around every shown element among `ids`, or null when none is shown. */
export const measureUnion = (ids: string[]): null | Rect => {
  const rects = ids
    .map((id) => document.getElementById(id))
    .filter(isTargetShown)
    .map((element) => element.getBoundingClientRect());

  if (!rects.length) return null;

  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));

  return { bottom, height: bottom - top, left, right, top, width: right - left };
};

/**
 * Places the card on the `preferred` side of the target, kept VIEWPORT_MARGIN inside the window:
 * first shifted along the target's edge, then flipped to the opposite side when the preferred one
 * has no room (and the opposite one has). The arrow points at the middle of the target's visible part.
 */
export const computeCardPosition = (target: Rect, card: Size, preferred: Side, viewport: Size): CardPosition => {
  const fits = (side: Side): boolean =>
    match(side)
      .with('right', () => target.right + CARD_GAP + card.width <= viewport.width - VIEWPORT_MARGIN)
      .with('left', () => target.left - CARD_GAP - card.width >= VIEWPORT_MARGIN)
      .with('bottom', () => target.bottom + CARD_GAP + card.height <= viewport.height - VIEWPORT_MARGIN)
      .with('top', () => target.top - CARD_GAP - card.height >= VIEWPORT_MARGIN)
      .exhaustive();
  const side = !fits(preferred) && fits(oppositeSide[preferred]) ? oppositeSide[preferred] : preferred;
  const centerX = (clamp(target.left, 0, viewport.width) + clamp(target.right, 0, viewport.width)) / 2;
  const centerY = (clamp(target.top, 0, viewport.height) + clamp(target.bottom, 0, viewport.height)) / 2;
  const maxLeft = viewport.width - VIEWPORT_MARGIN - card.width;
  const maxTop = viewport.height - VIEWPORT_MARGIN - card.height;

  if (side === 'left' || side === 'right') {
    const left = clamp(
      side === 'right' ? target.right + CARD_GAP : target.left - CARD_GAP - card.width,
      VIEWPORT_MARGIN,
      maxLeft,
    );
    const top = clamp(centerY - card.height / 2, VIEWPORT_MARGIN, maxTop);

    return { arrowOffset: clamp(centerY - top, ARROW_INSET, card.height - ARROW_INSET), left, side, top };
  }

  const top = clamp(
    side === 'bottom' ? target.bottom + CARD_GAP : target.top - CARD_GAP - card.height,
    VIEWPORT_MARGIN,
    maxTop,
  );
  const left = clamp(centerX - card.width / 2, VIEWPORT_MARGIN, maxLeft);

  return { arrowOffset: clamp(centerX - left, ARROW_INSET, card.width - ARROW_INSET), left, side, top };
};

/**
 * Records the scroll offsets of every scrollable ancestor of the given elements; the returned
 * function puts them back (found again by id when the element was re-created meanwhile).
 */
export const saveScrollPositions = (ids: string[]): (() => void) => {
  const saved = new Map<HTMLElement, { id: string; left: number; top: number }>();

  ids.forEach((id) => {
    let element = document.getElementById(id)?.parentElement ?? null;

    while (element) {
      const isScrollable =
        element.scrollTop ||
        element.scrollLeft ||
        element.scrollHeight > element.clientHeight ||
        element.scrollWidth > element.clientWidth;

      if (!saved.has(element) && isScrollable) {
        saved.set(element, { id: element.id, left: element.scrollLeft, top: element.scrollTop });
      }

      element = element.parentElement;
    }
  });

  return () => {
    saved.forEach(({ id, left, top }, element) => {
      const target = element.isConnected ? element : id ? document.getElementById(id) : null;

      if (target) {
        target.scrollTop = top;
        target.scrollLeft = left;
      }
    });
  };
};
