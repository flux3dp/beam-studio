import type { HistoryActionOptions, IBatchCommand } from '@core/interfaces/IHistory';

import { BatchCommand, ChangeElementCommand } from './history';
import { handleHistoryActionOptions } from './utils/handleHistoryActionOptions';

export const changeAttribute = (
  elem: Element,
  newAttributes: Record<string, null | string | undefined>,
): ChangeElementCommand | null => {
  const oldAttributes: Record<string, string> = {};

  for (const key in newAttributes) {
    const oldValue = elem.getAttribute(key) || '';

    // The same attributes may be applied to several elements in one operation.
    if (oldValue === (newAttributes[key] ?? '')) continue;

    oldAttributes[key] = oldValue;

    if (newAttributes[key] === undefined || newAttributes[key] === null) {
      elem.removeAttribute(key);
    } else {
      elem.setAttribute(key, newAttributes[key]);
    }
  }

  if (Object.keys(oldAttributes).length === 0) {
    return null;
  }

  return new ChangeElementCommand(elem, oldAttributes);
};

export const changeElementsAttribute = (
  elems: Element[],
  newAttributes: Record<string, null | string | undefined>,
  options: HistoryActionOptions = {},
): IBatchCommand => {
  const batchCmd = new BatchCommand('Change Elements Attribute');

  elems.forEach((elem) => {
    const cmd = changeAttribute(elem, newAttributes);

    if (cmd) {
      batchCmd.addSubCommand(cmd);
    }
  });

  handleHistoryActionOptions(batchCmd, options);

  return batchCmd;
};

export default changeAttribute;
