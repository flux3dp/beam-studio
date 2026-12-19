import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand } from '@core/app/svgedit/history/history';

import { dashArray, dashOffset } from './pattern';

export function editDashes(elements: Element[], attributes: (elem: Element) => Record<string, null | string>) {
  const batch = new BatchCommand('Change dashed line');

  for (const elem of elements) {
    const next = attributes(elem);

    // Beam edits dash lengths in drawing units. Imported pathLength
    // calibration would scale that physical pattern a second time.
    if (next[dashArray] && elem.hasAttribute('pathLength')) next.pathLength = null;

    if (elem.hasAttribute('style')) {
      const inline = (elem as SVGElement).style;

      if (inline.strokeDasharray || inline.strokeDashoffset) {
        const style = document.createElement('span').style;

        style.cssText = 'style' in next ? (next.style ?? '') : inline.cssText;

        if (dashArray in next) style.removeProperty(dashArray);

        if (dashOffset in next) style.removeProperty(dashOffset);

        next.style = style.cssText || null;
      }
    }

    const cmd = changeAttribute(elem, next);

    if (cmd) batch.addSubCommand(cmd);
  }

  return batch;
}

export const clearDashes = () => ({ [dashArray]: null, [dashOffset]: null });
