import history from '@core/app/svgedit/history/history';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';

import undoManager from '../../../history/undoManager';
import { captureDestination } from '../helpers/destination';

import { copyElements } from './copy';

export const cutSelectedElements = async (): Promise<void> => {
  const destinationIsCurrent = captureDestination();
  const elems = [...selectionManager.getSelectedElements(true)];
  const batchCommand = new history.BatchCommand('Cut Elements');

  await copyElements(elems);

  if (!destinationIsCurrent()) return;

  const selected = selectionManager.getSelectedElements();

  if (selected.length !== elems.length || elems.some((elem, i) => elem !== selected[i] || !elem.isConnected)) return;

  const command = deleteElements(elems, true);

  if (command && !command.isEmpty()) {
    batchCommand.addSubCommand(command);
    undoManager.addCommandToHistory(batchCommand);
  }
};
