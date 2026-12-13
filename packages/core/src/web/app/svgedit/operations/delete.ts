import history from '@core/app/svgedit/history/history';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import selector from '@core/app/svgedit/selector';
import { collectStlObjects, syncStlObjectsWithDom } from '@core/app/svgedit/stl/sync';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { HistoryActionOptions, IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { releaseUseReferences } from './releaseUseReferences';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

/** Pass-through removes its entire source layer before enlisting these references in its batch. */
export const deleteUseRef = (use: SVGUseElement, opts?: HistoryActionOptions): { cmd: IBatchCommand } => {
  const batchCmd = new history.BatchCommand(`Delete Use ${use.id} Ref`);

  releaseUseReferences([use], batchCmd);
  handleHistoryActionOptions(batchCmd, opts);

  return { cmd: batchCmd };
};

export const deleteElements = (elems: Element[], isSub = false): IBatchCommand => {
  const batchCmd = new history.BatchCommand('Delete Elements');
  // A conversion may finish after a document replacement that reused the same IDs.
  const content = document.getElementById('svgcontent');
  const targets = elems.filter((elem) => elem?.tagName && elem !== content && content?.contains(elem));

  if (!targets.length) return batchCmd;

  const selectorManager = selector.getSelectorManager();
  const deletedElems = [];
  // collected before the rects leave the DOM, and kept for undo: the meshes live outside the DOM,
  // so nothing else would take them off the 3D canvas or put them back
  const stlObjects = collectStlObjects(targets);

  for (const elem of targets) {
    if (!content?.contains(elem)) continue;

    // this will unselect the element and remove the selectedOutline
    selectorManager.releaseSelector(elem);
    // Remove the path if present.
    svgedit.path.removePath_(elem.id);

    let parent = elem.parentNode as Element;
    let elemToRemove = elem;

    // Get the parent if it's a single-child anchor
    if (parent?.tagName === 'a' && parent?.childNodes.length === 1) {
      elemToRemove = parent;
      parent = parent.parentNode as Element;
    }

    const { nextSibling } = elemToRemove;

    if (parent == null) {
      console.warn('The element has no parent', elem.id, elem.tagName);
    } else {
      parent.removeChild(elemToRemove);
      deletedElems.push(elem); // for the copy
      batchCmd.addSubCommand(new history.RemoveElementCommand(elemToRemove, nextSibling!, parent));
    }
  }

  releaseUseReferences(deletedElems, batchCmd);

  if (stlObjects.length) {
    syncStlObjectsWithDom(stlObjects);
    batchCmd.onAfter = () => syncStlObjectsWithDom(stlObjects);
  }

  if (!batchCmd.isEmpty() && !isSub) {
    svgCanvas.undoMgr.addCommandToHistory(batchCmd);
  }

  svgCanvas.call('changed', deletedElems);
  selectionManager.clearSelection();
  layerManager.checkVector();
  layerManager.checkGradient();

  return batchCmd;
};

export const deleteSelectedElements = (isSub = false): IBatchCommand => {
  const selectedElems = selectionManager.getSelectedElements(true);

  return deleteElements(selectedElems, isSub);
};

export default {
  deleteElements,
  deleteSelectedElements,
};
