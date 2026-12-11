import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand } from '@core/app/svgedit/history/history';

import { dashArray, dashOffset } from './pattern';

export function editDashes(elements: Element[], attributes: (elem: Element) => Record<string, null | string>) {
  const batch = new BatchCommand('Change dashed line');

  for (const elem of elements) {
    const cmd = changeAttribute(elem, attributes(elem));

    if (cmd) batch.addSubCommand(cmd);
  }

  return batch;
}

export const clearDashes = () => ({ [dashArray]: null, [dashOffset]: null });
