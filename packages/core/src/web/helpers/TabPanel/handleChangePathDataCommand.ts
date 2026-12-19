import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import type { ICommand } from '@core/interfaces/IHistory';

const { svgedit } = window;

type HandleChangePathDataCommandParams = {
  batchCommand?: BatchCommand;
  d: string;
  element: SVGPathElement;
  /** Initial normalized geometry, before any bridge edits. */
  originalD?: string;
  subCommand?: ICommand;
};

export function handleChangePathDataCommand({
  batchCommand = new history.BatchCommand('Tab Panel'),
  d,
  element,
  originalD,
  subCommand,
}: HandleChangePathDataCommandParams): void {
  if (d === originalD) {
    // Opening Tabs temporarily converts non-path objects to paths.
    subCommand?.doUnapply();

    return;
  }

  const changes = { d: element.getAttribute('d') ?? '' };

  element.setAttribute('d', d);
  // to normalize & upperCase the path data
  element.setAttribute('d', svgedit.utilities.convertPath(element));

  const command = new history.ChangeElementCommand(element, changes);
  const transform = element.getAttribute('transform');

  // Tab gaps edit only the contour. Prevent history from relocating an
  // imported rotation pivot to the center of the altered geometry.
  if (transform) {
    command.oldValues.transform = transform;
    command.newValues.transform = transform;
  }

  if (subCommand) batchCommand.addSubCommand(subCommand);

  batchCommand.addSubCommand(command);
  undoManager.addCommandToHistory(batchCommand);

  selectionManager.selectOnly([element], true);
}
