import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { doBooleanOperationOnSelected } from '@core/app/svgedit/operations/booleanOperation';
import selectionManager from '@core/app/svgedit/selection';
import { convertElementsToPathInTempGroup } from '@core/helpers/path/convertElementsToPathInTempGroup';

export const convertAndBooleanOperate = async ({
  element,
  operation,
}: {
  element: SVGGElement;
  operation: 'diff' | 'intersect' | 'union' | 'xor';
}): Promise<void> => {
  if (!selectionManager.isTempGroup(element)) return;

  const parentCommand = new history.BatchCommand(
    `${operation.charAt(0).toUpperCase() + operation.slice(1)} Selected Elements`,
  );

  const converted = await convertElementsToPathInTempGroup({ element, parentCommand });

  if (converted.length === 1 && selectionManager.isTempGroup(converted[0])) {
    await doBooleanOperationOnSelected(operation, { parentCmd: parentCommand });
  }

  if (!parentCommand.isEmpty()) undoManager.addCommandToHistory(parentCommand);
};
