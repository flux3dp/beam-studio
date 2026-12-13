import history from '@core/app/svgedit/history/history';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import { syncStlTransformsFromRects } from '@core/app/svgedit/stl/clipboard';
import type { HistoryActionOptions, IBatchCommand } from '@core/interfaces/IHistory';

import { captureDestination } from '../helpers/destination';

import { copyElements } from './copy';
import { pasteElements } from './paste';

/**
 * Create deep DOM copies (clones) of all selected elements
 * @param dx dx of the cloned elements
 * @param dy dy of the cloned elements
 */
export const cloneElements = async (
  elements: Element[],
  dx: number | number[],
  dy: number | number[],
  {
    callChangOnMove = true,
    selectElement = true,
    ...historyOpts
  }: HistoryActionOptions & { callChangOnMove?: boolean; selectElement?: boolean } = {},
): Promise<null | { cmd: IBatchCommand; elems: Element[] }> => {
  const batchCmd = new history.BatchCommand('Clone elements');
  const destinationIsCurrent = captureDestination();

  await copyElements(elements);

  if (!destinationIsCurrent()) return null;

  const pasteRes = await pasteElements({ isSubCmd: true, selectElement, type: 'inPlace' });

  if (!pasteRes) return null;

  const { cmd: pasteCommand, elems } = pasteRes;

  if (pasteCommand && !pasteCommand.isEmpty()) {
    batchCmd.addSubCommand(pasteCommand);
  }

  const moveCommand = moveElements(dx, dy, elems, false, !callChangOnMove);

  if (moveCommand && !moveCommand.isEmpty()) {
    batchCmd.addSubCommand(moveCommand);
  }

  // the clone offset was applied to the projection rects only; the 3D objects have to follow
  syncStlTransformsFromRects(elems, batchCmd);

  handleHistoryActionOptions(batchCmd, historyOpts);

  return { cmd: batchCmd, elems };
};

/**
 * Create deep DOM copies (clones) of all selected elements
 * @param dx dx of the cloned elements
 * @param dy dy of the cloned elements
 */
export const cloneSelectedElements = async (
  dx: number | number[],
  dy: number | number[],
  options: HistoryActionOptions & {
    callChangOnMove?: boolean;
    selectElement?: boolean;
  } = {
    callChangOnMove: true,
    selectElement: true,
  },
): Promise<null | { cmd: IBatchCommand; elems: Element[] }> => {
  const selectedElems = selectionManager.getSelectedElements(true);
  const clonedResult = await cloneElements(selectedElems, dx, dy, options);

  if (clonedResult) selectionManager.tempGroupSelectedElements();

  return clonedResult;
};
