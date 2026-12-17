import NS from '@core/app/constants/namespaces';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';

import { attributesFor, writeCorners } from './model';
import type { CornerModel } from './utils/geometry';

export function applyCorners(elem: Element, model: CornerModel) {
  if (elem.localName === 'path') {
    return { command: changeAttribute(elem, attributesFor(model)), path: elem as SVGPathElement };
  }

  if (!elem.parentNode || !Object.keys(model.corners).length) return null;

  // Preserve the layer, paint, clip, transform, id and stack position on first conversion.
  const path = elem.ownerDocument.createElementNS(NS.SVG, 'path');

  for (const attr of Array.from(elem.attributes)) {
    if (!['cx', 'cy', 'points', 'r', 'sides'].includes(attr.name)) {
      path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
    }
  }
  // Object List and the stock picker use an imported SVG title as the label.
  for (const child of elem.children) {
    if (child.matches('title,desc')) path.append(child.cloneNode(true));
  }
  writeCorners(path, model);

  const batch = new BatchCommand('Apply vertex corners');
  const remove = new RemoveElementCommand(elem, elem.nextSibling, elem.parentNode);

  elem.replaceWith(path);
  batch.addSubCommand(remove);
  batch.addSubCommand(new InsertElementCommand(path));

  return { command: batch, path };
}
