import React from 'react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { MoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getArrangeSelection } from '@core/app/svgedit/operations/arrangeSelection';
import selectionManager from '@core/app/svgedit/selection';
import type { ILang } from '@core/interfaces/ILang';

import styles from './ObjectList.module.scss';
import { orderLayerChildren, toArtwork } from './projection';
import { useObjectListStore } from './store';
import type { ObjectRow } from './types';

type Direction = 'backward' | 'forward';
type Reason = 'move_adjacent' | 'move_at_back' | 'move_at_front' | 'move_protected' | 'move_search' | 'move_selection';

interface Step {
  direction: Direction;
  layer: Element;
  members: Element[];
  neighbour: Element;
}

type Steps = Record<Direction, Reason | Step>;

const blocked = (reason: Reason): Steps => ({ backward: reason, forward: reason });
const isProtected = (element: Element) =>
  element.matches('[display="none"], [visibility="hidden"], [data-lock="true"], .lock');

/** Read the unfiltered paint order without releasing the selection. Null keeps single-object behaviour. */
export const getStackSteps = (row?: ObjectRow): null | Steps => {
  const selected = selectionManager.getSelectedElements();
  const temp = selected.length === 1 && selected[0].getAttribute('data-tempgroup') === 'true' ? selected[0] : null;

  if (!temp && selected.length <= 1) return null;

  const members = temp ? getArrangeSelection(temp) : selected;
  const picked = new Set(members);

  if (row && !picked.has(row.entry.element)) return blocked('move_selection');

  if (useCanvasStore.getState().drawerMode === 'object-list' && useObjectListStore.getState().query.trim()) {
    return blocked('move_search');
  }

  if (picked.size < 2 || temp?.getAttribute('transform')) return blocked('move_adjacent');

  const original = members[0].getAttribute('data-original-layer');
  const layer = temp ? layerManager.getLayerElementByName(original ?? '') : members[0].parentElement;

  if (
    !layer?.isConnected ||
    !layer.matches('#svgcontent > g.layer') ||
    !isLayerOnCanvas(layer) ||
    (temp &&
      (temp.parentNode !== layer.parentNode ||
        members.some((el) => el.getAttribute('data-original-layer') !== original))) ||
    members.some((el) => el.parentNode !== (temp ?? layer) || toArtwork(el) !== el)
  ) {
    return blocked('move_adjacent');
  }

  if (isProtected(layer) || members.some(isProtected)) return blocked('move_protected');

  // Use the order the row menu actually showed. The canvas menu and the final check read it live.
  const order = row
    ? row.layer.objects.map(({ element }) => element).reverse()
    : orderLayerChildren(layer, temp ? members : []).filter(toArtwork);
  const start = order.findIndex((el) => picked.has(el));
  const block = order.slice(start, start + members.length);

  if (start < 0 || block.length !== members.length || !block.every((el) => picked.has(el))) {
    return blocked('move_adjacent');
  }

  const step = (direction: Direction, neighbour?: Element): Reason | Step => {
    if (!neighbour) return direction === 'forward' ? 'move_at_front' : 'move_at_back';

    if (neighbour.parentNode !== layer || toArtwork(neighbour) !== neighbour) return 'move_adjacent';

    if (isProtected(neighbour)) return 'move_protected';

    return { direction, layer, members: block, neighbour };
  };

  return { backward: step('backward', order[start - 1]), forward: step('forward', order[start + block.length]) };
};

export const stackItem = (label: string, step: Reason | Step, t: ILang['object_list']) =>
  typeof step === 'string'
    ? {
        disabled: true,
        label: (
          <span>
            {label}
            <small className={styles.moveReason}>{t[step]}</small>
          </span>
        ),
      }
    : { disabled: false, label };

export const moveStack = (step: Reason | Step): void => {
  if (typeof step === 'string') return;

  const { direction, layer, members, neighbour } = step;
  const current = getStackSteps()?.[direction];

  if (
    !current ||
    typeof current === 'string' ||
    current.neighbour !== neighbour ||
    current.layer !== layer ||
    current.members.length !== members.length ||
    current.members.some((el, index) => el !== members[index])
  ) {
    return;
  }

  keepFocusDuring(() => {
    autoAlign.batchSelectionChanges(() => {
      const grouped = selectionManager.isMultiSelecting;

      selectionManager.getSelectedElements(true);
      try {
        if (neighbour.parentNode !== layer || members.some((el) => el.parentNode !== layer)) return;

        // Swap just the neighbour across the entire run. Both history anchors must be real layer
        // siblings, captured after releasing the temporary group and before gathering it again.
        const oldNext = neighbour.nextSibling;
        const next = direction === 'forward' ? members[0] : members[members.length - 1].nextSibling;

        layer.insertBefore(neighbour, next);
        undoManager.addCommandToHistory(new MoveElementCommand(neighbour, oldNext, layer));
      } finally {
        if (grouped) selectionManager.tempGroupSelectedElements();
      }
    });
  });
};
