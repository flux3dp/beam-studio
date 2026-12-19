import NS from '@core/app/constants/namespaces';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';

import { getTransformList, hasSizeTransform } from '../transform/transformlist';

import { attributesFor, writeCorners } from './model';
import { type CornerModel, transformSource } from './utils/geometry';

export function applyCorners(elem: Element, model: CornerModel) {
  // A requested radius is in drawing units. Absorb any retained scale
  // into the source before constructing the tangent points and arcs.
  const list = getTransformList(elem as SVGGraphicsElement);
  const placement: { style?: null | string; transform?: null | string } = {};

  if (list && hasSizeTransform(elem as SVGElement)) {
    const rotation = elem.getAttribute('transform')?.match(/^\s*rotate\([^)]*\)/)?.[0];
    const matrix = window.svgedit.math.transformListToTransform(list, rotation ? 1 : 0).matrix;

    model = { ...model, source: transformSource(model.source, matrix) };
    placement.transform = rotation ?? null;
  }

  if (elem.localName === 'path') {
    if (elem.hasAttribute('style') && (elem as SVGPathElement).style.getPropertyValue('d')) {
      const style = document.createElement('span').style;

      style.cssText = (elem as SVGPathElement).style.cssText;
      style.removeProperty('d');
      placement.style = style.cssText || null;
    }

    return { command: changeAttribute(elem, { ...attributesFor(model), ...placement }), path: elem as SVGPathElement };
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

  if (placement.transform) path.setAttribute('transform', placement.transform);
  else if (placement.transform === null) path.removeAttribute('transform');

  writeCorners(path, model);

  const batch = new BatchCommand('Apply vertex corners');
  const remove = new RemoveElementCommand(elem, elem.nextSibling, elem.parentNode);

  elem.replaceWith(path);
  batch.addSubCommand(remove);
  batch.addSubCommand(new InsertElementCommand(path));

  return { command: batch, path };
}
