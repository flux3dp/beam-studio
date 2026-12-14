import NS from '@core/app/constants/namespaces';
import { GROUP_ANGLES_ATTR, GROUP_IDS_ATTR } from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SymbolAttr } from './constants';
import { getDefLayerGroups } from './getters';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const copyWithNewIds = (elem: Element): Element => svgCanvas.getCurrentDrawing().copyElem(elem) as Element;

const GROUP_ATTRS = [GROUP_IDS_ATTR, GROUP_ANGLES_ATTR];

/**
 * Removes cross-layer group ids from `root` and its descendants. Definition content holds none: every
 * instance is a copy of it, so the ids would make the content of instances that are unlinked and
 * ungrouped later join one group (docs/prd/symbol.md §5.4). The instance takes the group's place.
 */
export const removeGroupIds = (root: Element, batchCmd?: IBatchCommand): void => {
  [root, ...Array.from(root.querySelectorAll(GROUP_ATTRS.map((attr) => `[${attr}]`).join(',')))].forEach((elem) => {
    const oldValues = Object.fromEntries(
      GROUP_ATTRS.filter((attr) => elem.hasAttribute(attr)).map((attr) => [attr, elem.getAttribute(attr)]),
    );

    if (Object.keys(oldValues).length === 0) return;

    GROUP_ATTRS.forEach((attr) => elem.removeAttribute(attr));
    batchCmd?.addSubCommand(new history.ChangeElementCommand(elem, oldValues));
  });
};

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

/**
 * The transform of an instance placed with its base point at (x, y). It is written as a matrix, not
 * a translate: the mouse resize puts its scale before a matrix item of the list and after anything
 * else, so a translate would be scaled in the wrong coordinate space (docs/prd/symbol.md §5.2)
 */
export const getPlacementTransform = (x: number, y: number): string => `matrix(1,0,0,1,${x},${y})`;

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
