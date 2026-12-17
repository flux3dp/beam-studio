import { BatchCommand, MoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateElementColor from '@core/helpers/color/updateElementColor';
import moveElementsToLayer, { moveWithSymbols } from '@core/helpers/layer/moveToLayer';

import { hiddenInList, toArtwork } from './projection';
import type { LayerEntry, ObjectEntry, Projection } from './types';

/**
 * Where a dragged row lands, in list terms: above a row means immediately in front of it, below
 * means immediately behind it, and a layer heading means frontmost in that layer.
 */
export type DropPosition = 'above' | 'below' | 'top';

export interface DropTarget {
  /** The row the drop is above or below; null for a layer heading */
  anchorKey: null | string;
  layerKey: string;
  position: DropPosition;
}

export interface MovePlan {
  element: SVGElement;
  isCrossLayer: boolean;
  /** The destination layer */
  layer: LayerEntry;
  /** The DOM node the element goes before (null: the end of the layer, i.e. frontmost) */
  nextSibling: Node | null;
  source: LayerEntry;
}

const nextArtworkOf = (node: Node | null): Element | null => {
  let current = node;

  while (current && (current.nodeType !== Node.ELEMENT_NODE || !toArtwork(current as Element))) {
    current = current.nextSibling;
  }

  return current as Element | null;
};

/**
 * Check a drop against the document as it is now and turn it into a DOM position. Null for anything
 * that must not move: a stale row, an object in a temporary selection group, a hidden or locked
 * layer at either end, another layer while those moves are off, or a drop that changes nothing.
 * The layer title and any other non-artwork child keep their places.
 */
export const planMove = (
  projection: Projection,
  entry: ObjectEntry,
  target: DropTarget,
  { allowCrossLayer }: { allowCrossLayer: boolean },
): MovePlan | null => {
  const current = projection.byKey.get(entry.key);
  const source = current && projection.layerByKey.get(current.layerKey);
  const layer = projection.layerByKey.get(target.layerKey);

  if (!current || current.element !== entry.element || !source || !layer) return null;

  if (source.isHidden || source.isLocked || layer.isHidden || layer.isLocked || current.isHidden) return null;

  // A printing-boundary prompt can finish before the next projected frame.
  if (
    [source.group, layer.group].some(
      (group) => !group.isConnected || group.matches('[display="none"],[data-lock="true"]'),
    )
  ) {
    return null;
  }

  const { element } = current;

  if (element.parentNode !== source.group) return null;

  const isCrossLayer = layer !== source;

  if (isCrossLayer && !allowCrossLayer) return null;

  let nextSibling: Node | null = null;

  if (target.position !== 'top') {
    const anchor = target.anchorKey ? projection.byKey.get(target.anchorKey) : undefined;

    if (!anchor || anchor.layerKey !== layer.key || anchor.element.parentNode !== layer.group) return null;

    if (
      anchor.element === element ||
      anchor.isHidden ||
      hiddenInList(anchor.element) ||
      anchor.element.matches('[data-lock="true"], .lock')
    ) {
      return null;
    }

    // the list is frontmost first, the DOM paints last on top: in front of a row is after it
    nextSibling = target.position === 'above' ? anchor.element.nextSibling : anchor.element;
  }

  if (!isCrossLayer) {
    const plannedNext = nextArtworkOf(nextSibling);

    if (plannedNext === element || plannedNext === nextArtworkOf(element.nextSibling)) return null;
  }

  return { element, isCrossLayer, layer, nextSibling, source };
};

/** The drop one step forward (up the list) or backward (down), or null at the layer's edge */
export const getStepTarget = (projection: Projection, entry: ObjectEntry, direction: -1 | 1): DropTarget | null => {
  const layer = projection.layerByKey.get(entry.layerKey);
  const index = layer?.objects.findIndex(({ key }) => key === entry.key) ?? -1;
  const neighbour = index >= 0 ? layer!.objects[index + direction] : undefined;

  if (!layer || !neighbour) return null;

  return { anchorKey: neighbour.key, layerKey: layer.key, position: direction < 0 ? 'above' : 'below' };
};

/** Restack within the layer as one undo step: the element keeps its layer, settings and selection */
export const restack = ({ element, layer, nextSibling }: MovePlan): void => {
  const oldParent = element.parentNode!;
  const oldNextSibling = element.nextSibling;

  layer.group.insertBefore(element, nextSibling);
  undoManager.addCommandToHistory(new MoveElementCommand(element, oldNextSibling, oldParent));
};

/**
 * Move to another layer and place it there, as one undo step: the existing move-to-layer batch
 * (reparent, take the destination's colour) plus the placement beside the chosen row. The
 * destination becomes the current layer, as with the other Move to layer commands. Anything that
 * fails half way is rolled back.
 */
export const moveAcrossLayers = (
  { element, layer, nextSibling }: MovePlan,
  batch = moveElementsToLayer(layer.name, [element]),
): boolean => {
  if (!batch || batch.isEmpty()) return false;

  try {
    if (nextSibling) {
      const oldParent = element.parentNode!;
      const oldNextSibling = element.nextSibling;

      layer.group.insertBefore(element, nextSibling);
      batch.addSubCommand(new MoveElementCommand(element, oldNextSibling, oldParent));
    }
  } catch (error) {
    console.error('Object list: placing the moved object failed, undoing the move', error);
    batch.unapply(undefined);
    // back in its own layer, with that layer's colour
    updateElementColor(element);

    return false;
  }

  undoManager.addCommandToHistory(batch);
  layerManager.setSelectedLayers([layer.name]);

  return true;
};

/** A symbol move can rebuild the row. Place and select the replacement in the same undo step. */
export const moveSymbolAcrossLayers = async (plan: MovePlan): Promise<null | SVGElement> => {
  const batch = new BatchCommand('Move Elements to Layer');
  const result = await moveWithSymbols([plan.element], plan.layer.name, batch);
  const element = result?.elements[0];

  if (!element || element.parentNode !== plan.layer.group) {
    if (!batch.isEmpty()) batch.unapply(undefined);

    return null;
  }

  return moveAcrossLayers({ ...plan, element }, batch) ? element : null;
};
