import type { BatchCommand } from '@core/app/svgedit/history/history';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { isTransparentPaint } from '@core/helpers/color/isTransparentPaint';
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

  const changes: Record<string, string> = { d: element.getAttribute('d') ?? '' };
  const { style } = element;
  const fill = style.fill || element.getAttribute('fill');
  const stroke = style.stroke || element.getAttribute('stroke');
  const outline = fill && !isTransparentPaint(fill) && (!stroke || isTransparentPaint(stroke));

  if (style.getPropertyValue('d') || outline) {
    changes.style = element.getAttribute('style') ?? '';
    style.removeProperty('d');

    // Open cuts cannot carry a solid fill. Reuse its paint for the cut line.
    if (outline) {
      style.stroke = fill;
      style.fill = 'none';
      style.strokeOpacity = style.fillOpacity || element.getAttribute('fill-opacity') || '1';

      if (Number.parseFloat(style.strokeWidth || element.getAttribute('stroke-width') || '1') === 0) {
        style.strokeWidth = '1';
      }
    }
  }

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
