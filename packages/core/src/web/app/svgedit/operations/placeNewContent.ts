/**
 * Places newly inserted content where the user can see it.
 *
 * The content is centred in the part of the work area visible on screen (not under the rulers or a
 * panel that stays open over the canvas) and kept inside the work area. Each further insert in the
 * same view steps 5 mm right and down, bouncing back at the edges, so new items do not stack exactly.
 * Panning, zooming, resizing, switching work area, any other edit, Undo or Redo starts a new sequence.
 */
import layoutConstants from '@core/app/constants/layout-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import type { IBatchCommand } from '@core/interfaces/IHistory';

/** Cascade step between consecutive inserts, in scene units (10 = 1 mm) */
export const CASCADE_STEP = 50;

export interface PlacementRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

interface Bounds {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

interface Point {
  x: number;
  y: number;
}

type Direction = -1 | 1;

export interface CascadeState {
  center: Point;
  direction: { x: Direction; y: Direction };
}

export interface PlaceNewContentOptions {
  /**
   * A panel that stays open over the canvas after the insert (for example the Elements drawer on wide
   * windows). The part of the canvas it covers is not used for placement.
   */
  coveredBy?: Element | null;
}

interface Sequence extends CascadeState {
  command: IBatchCommand;
  revision: number;
  viewKey: string;
}

let sequence: null | Sequence = null;

const toBounds = ({ height, width, x, y }: PlacementRect): Bounds => ({
  maxX: x + width,
  maxY: y + height,
  minX: x,
  minY: y,
});

const intersect = (a: Bounds, b: Bounds): Bounds | null => {
  const result = {
    maxX: Math.min(a.maxX, b.maxX),
    maxY: Math.min(a.maxY, b.maxY),
    minX: Math.max(a.minX, b.minX),
    minY: Math.max(a.minY, b.minY),
  };

  return result.maxX > result.minX && result.maxY > result.minY ? result : null;
};

/** The largest part of `area` that `cover` does not overlap */
export const subtractCover = (area: Bounds, cover: Bounds): Bounds => {
  if (!intersect(area, cover)) return area;

  const candidates: Bounds[] = [
    { ...area, maxX: Math.min(area.maxX, cover.minX) },
    { ...area, minX: Math.max(area.minX, cover.maxX) },
    { ...area, maxY: Math.min(area.maxY, cover.minY) },
    { ...area, minY: Math.max(area.minY, cover.maxY) },
  ].filter(({ maxX, maxY, minX, minY }) => maxX > minX && maxY > minY);

  if (candidates.length === 0) return area;

  const size = ({ maxX, maxY, minX, minY }: Bounds) => (maxX - minX) * (maxY - minY);

  return candidates.reduce((best, candidate) => (size(candidate) > size(best) ? candidate : best));
};

/** Keeps an item of `size` centred at `center` inside [min, max]; too large items align to `min` */
const clampAxis = (center: number, size: number, min: number, max: number): number => {
  if (size > max - min) return min + size / 2;

  return Math.min(Math.max(center, min + size / 2), max - size / 2);
};

/**
 * Decides where the centre of new content goes. Pure: all geometry in scene units.
 *
 * @param bbox the content's bounding box
 * @param view the visible part of the canvas, or null when unknown
 * @param bed the work area bounds
 * @param previous the previous insert of the same sequence, or null to start one
 * @returns the new centre and the cascade state for the next insert
 */
export const computePlacement = (
  bbox: PlacementRect,
  view: null | PlacementRect,
  bed: Bounds,
  previous: CascadeState | null,
): CascadeState & { exposed: Bounds | null } => {
  const exposed = view ? intersect(toBounds(view), bed) : null;
  const direction = { ...(previous?.direction ?? { x: 1 as Direction, y: 1 as Direction }) };

  if (!exposed) {
    // No work area on screen: the legal position nearest to the middle of the view
    const target = view
      ? { x: view.x + view.width / 2, y: view.y + view.height / 2 }
      : { x: (bed.minX + bed.maxX) / 2, y: (bed.minY + bed.maxY) / 2 };

    return {
      center: {
        x: clampAxis(target.x, bbox.width, bed.minX, bed.maxX),
        y: clampAxis(target.y, bbox.height, bed.minY, bed.maxY),
      },
      direction,
      exposed,
    };
  }

  const placeAxis = (axis: 'x' | 'y'): number => {
    const [size, min, max, bedMin, bedMax] =
      axis === 'x'
        ? [bbox.width, exposed.minX, exposed.maxX, bed.minX, bed.maxX]
        : [bbox.height, exposed.minY, exposed.maxY, bed.minY, bed.maxY];
    const centred = clampAxis((min + max) / 2, size, bedMin, bedMax);

    // Larger than the visible work area on this axis: hold it centred
    if (!previous || size >= max - min) return centred;

    const low = min + size / 2;
    const high = max - size / 2;
    let next = previous.center[axis] + CASCADE_STEP * direction[axis];

    if (next > high) {
      next = high;
      direction[axis] = -1;
    } else if (next < low) {
      next = low;
      direction[axis] = 1;
    }

    return next;
  };

  return { center: { x: placeAxis('x'), y: placeAxis('y') }, direction, exposed };
};

const getWorkareaElement = (): HTMLElement | null => document.getElementById('workarea');

/** The visible part of the canvas in client (screen) pixels */
const getVisibleClientBounds = (workarea: HTMLElement, coveredBy?: Element | null): Bounds => {
  const rect = workarea.getBoundingClientRect();
  const rulerWidth = useGlobalPreferenceStore.getState().show_rulers ? layoutConstants.rulerWidth : 0;
  const visible = {
    maxX: rect.left + workarea.clientWidth,
    maxY: rect.top + workarea.clientHeight,
    minX: rect.left + rulerWidth,
    minY: rect.top + rulerWidth,
  };

  if (!coveredBy) return visible;

  const cover = coveredBy.getBoundingClientRect();

  return subtractCover(visible, { maxX: cover.right, maxY: cover.bottom, minX: cover.left, minY: cover.top });
};

/** 2D affine matrix, as in DOMMatrix: x' = a x + c y + e, y' = b x + d y + f */
type Affine = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;

const getContentMatrix = (): Affine | null => {
  const svgcontent = document.getElementById('svgcontent') as null | SVGSVGElement;

  return svgcontent?.getScreenCTM?.() ?? null;
};

const invert = ({ a, b, c, d, e, f }: Affine): Affine | null => {
  const det = a * d - b * c;

  if (!det) return null;

  return { a: d / det, b: -b / det, c: -c / det, d: a / det, e: (c * f - d * e) / det, f: (b * e - a * f) / det };
};

const apply = ({ a, b, c, d, e, f }: Affine, x: number, y: number): Point => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
});

const transformBounds = ({ maxX, maxY, minX, minY }: Bounds, matrix: Affine): Bounds => {
  const p1 = apply(matrix, minX, minY);
  const p2 = apply(matrix, maxX, maxY);

  return {
    maxX: Math.max(p1.x, p2.x),
    maxY: Math.max(p1.y, p2.y),
    minX: Math.min(p1.x, p2.x),
    minY: Math.min(p1.y, p2.y),
  };
};

const getViewKey = (workarea: HTMLElement): string =>
  [
    workarea.scrollLeft,
    workarea.scrollTop,
    workarea.clientWidth,
    workarea.clientHeight,
    workareaManager.zoomRatio,
    workareaManager.model,
  ].join(',');

/** Scrolls the canvas, without zooming, just enough to show `item` inside `visible` (client pixels) */
const scrollIntoVisible = (workarea: HTMLElement, item: Bounds, visible: Bounds): void => {
  const shift = (itemMin: number, itemMax: number, min: number, max: number): number => {
    if (itemMax - itemMin > max - min) return itemMin - min;

    if (itemMin < min) return itemMin - min;

    if (itemMax > max) return itemMax - max;

    return 0;
  };

  workarea.scrollLeft += shift(item.minX, item.maxX, visible.minX, visible.maxX);
  workarea.scrollTop += shift(item.minY, item.maxY, visible.minY, visible.maxY);
};

/**
 * Moves freshly inserted content to the middle of the visible work area (see the module comment).
 *
 * All `elems` move by one offset, so their layout relative to each other is kept. The move is added
 * as a sub-command of `parentCmd`, which should already hold the insert command: one Undo then
 * removes the content, and Redo brings it back where it was placed. Add `parentCmd` to the undo
 * history right after this call, so the next insert can tell whether anything happened in between.
 *
 * @param elems the inserted elements, already in the canvas
 * @param parentCmd the batch command of the insert
 * @param options.coveredBy a panel that stays open over the canvas after the insert
 */
export const placeNewContent = (
  elems: SVGGraphicsElement[],
  parentCmd: IBatchCommand,
  { coveredBy }: PlaceNewContentOptions = {},
): void => {
  const workarea = getWorkareaElement();
  const matrix = getContentMatrix();

  if (!workarea || !matrix || elems.length === 0) return;

  const bbox = getBBoxFromElements(elems, { ignoreRotation: false });

  if (![bbox.x, bbox.y, bbox.width, bbox.height].every(Number.isFinite)) return;

  const toScene = invert(matrix);

  if (!toScene) return;

  const visibleClient = getVisibleClientBounds(workarea, coveredBy);
  const visibleScene = transformBounds(visibleClient, toScene);
  const view = {
    height: visibleScene.maxY - visibleScene.minY,
    width: visibleScene.maxX - visibleScene.minX,
    x: visibleScene.minX,
    y: visibleScene.minY,
  };
  const continues =
    !!sequence &&
    sequence.viewKey === getViewKey(workarea) &&
    undoManager.getLastCommand() === sequence.command &&
    undoManager.getRevision() === sequence.revision;
  const { center, direction, exposed } = computePlacement(
    bbox,
    view,
    workareaManager.boundary,
    continues ? sequence : null,
  );
  const dx = center.x - (bbox.x + bbox.width / 2);
  const dy = center.y - (bbox.y + bbox.height / 2);

  if (dx !== 0 || dy !== 0) {
    const moveCmd = moveElements(
      elems.map(() => dx),
      elems.map(() => dy),
      elems,
      false,
    );

    if (moveCmd && !moveCmd.isEmpty()) parentCmd.addSubCommand(moveCmd);
  }

  if (!exposed) {
    const itemScene = {
      maxX: center.x + bbox.width / 2,
      maxY: center.y + bbox.height / 2,
      minX: center.x - bbox.width / 2,
      minY: center.y - bbox.height / 2,
    };

    scrollIntoVisible(workarea, transformBounds(itemScene, matrix), visibleClient);
  }

  sequence = {
    center,
    command: parentCmd,
    direction,
    // the caller adds parentCmd to the history next
    revision: undoManager.getRevision() + 1,
    viewKey: getViewKey(workarea),
  };
};

/** Forgets the current cascade; for tests */
export const resetPlacementSequence = (): void => {
  sequence = null;
};

export default placeNewContent;
