import NS from '@core/app/constants/namespaces';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SymbolAttr } from './constants';
import { getDefLayerGroups } from './getters';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const copyWithNewIds = (elem: Element): Element => svgCanvas.getCurrentDrawing().copyElem(elem) as Element;

/**
 * Copies of the definition content of one layer, with fresh ids. The variable text offsets of the
 * copies are the definition offsets plus the instance offset (docs/prd/symbol.md §5.8).
 */
export const copyDefLayerContent = (defLayerGroup: Element, instanceVtOffset = 0): Element[] =>
  Array.from(defLayerGroup.children).map((child) => {
    const copy = copyWithNewIds(child);

    if (instanceVtOffset) {
      const vtElems = [copy, ...Array.from(copy.querySelectorAll('[data-vt-offset]'))].filter((elem) =>
        elem.hasAttribute('data-vt-offset'),
      );

      vtElems.forEach((elem) => {
        elem.setAttribute('data-vt-offset', String(Number(elem.getAttribute('data-vt-offset')) + instanceVtOffset));
      });
    }

    return copy;
  });

/** The definition layer group an instance group on `layerName` is built from */
export const getDefLayerGroup = (def: Element, layerName: null | string | undefined): null | SVGGElement => {
  const groups = getDefLayerGroups(def);

  return groups.find((group) => group.getAttribute(SymbolAttr.defLayer) === layerName) ?? null;
};

export const getInstanceVtOffset = (group: Element): number => Number(group.getAttribute(SymbolAttr.vtOffset)) || 0;

/**
 * Replaces the children of an instance group with fresh copies of the definition content, without
 * history: for groups that are not in the document yet (paste) or whose whole subtree is recorded by
 * the caller.
 */
export const fillInstanceGroup = (group: SVGGElement, defLayerGroup: Element): void => {
  while (group.firstChild) group.firstChild.remove();

  copyDefLayerContent(defLayerGroup, getInstanceVtOffset(group)).forEach((child) => group.appendChild(child));
};

export const createInstanceGroup = ({
  defId,
  instanceId,
  transform,
}: {
  defId: string;
  instanceId: string;
  transform?: string;
}): SVGGElement => {
  const group = document.createElementNS(NS.SVG, 'g') as SVGGElement;

  group.id = svgCanvas.getNextId();
  group.setAttribute(SymbolAttr.instance, instanceId);
  group.setAttribute(SymbolAttr.ref, defId);

  if (transform) group.setAttribute('transform', transform);

  return group;
};
