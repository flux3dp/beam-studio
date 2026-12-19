import NS from '@core/app/constants/namespaces';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getGroupCanvasId } from '@core/app/svgedit/canvases/registry';
import {
  copyGroupIds,
  getGroupIds,
  getGroupMembers,
  GROUP_ANGLES_ATTR,
  GROUP_IDS_ATTR,
  newGroupId,
  setGroupIds,
} from '@core/app/svgedit/group/crossLayerGroup';
import history from '@core/app/svgedit/history/history';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { ensureSymbolLayer, symbolLayerKey } from './canvasLayers';
import { SymbolAttr } from './constants';
import { copySiblingsWithNewIds } from './copyContent';
import { getDefLayerGroups } from './getters';
import updateCopyColor from './updateCopyColor';
import { getInstanceVtOffset, offsetFields } from './vtOffset';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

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
export const copyDefLayerContent = (defLayerGroup: Element, instanceVtOffset = 0): Element[] => {
  const paint = Array.from(defLayerGroup.attributes).filter(({ name }) =>
    /^(?:fill(?:-opacity|-rule)?|stroke(?:-width|-opacity|-linecap|-linejoin|-dasharray|-dashoffset|-miterlimit)?|color)$/.test(
      name,
    ),
  );

  const copies = copySiblingsWithNewIds(Array.from(defLayerGroup.children)).map((copy) => {
    // The layer container itself is not inserted. Pass only inherited paint
    // on to its roots, preserving explicit overrides in each subtree.
    for (const { name, value } of paint) {
      if (!copy.hasAttribute(name)) copy.setAttribute(name, value);
    }

    if (instanceVtOffset) {
      const vtElems = Array.from(copy.querySelectorAll(offsetFields));

      if (copy.matches(offsetFields)) vtElems.push(copy);

      vtElems.forEach((elem) => {
        elem.setAttribute('data-vt-offset', String(Number(elem.getAttribute('data-vt-offset')) + instanceVtOffset));
      });
    }

    return copy;
  });

  const transform = defLayerGroup.getAttribute('transform');

  if (!transform || !copies.length) return copies;

  // Preserve the layer coordinate system when the layer container is
  // replaced by an instance with its own placement transform.
  const frame = document.createElementNS(NS.SVG, 'g');

  frame.id = svgCanvas.getNextId();
  frame.setAttribute('transform', transform);

  const origin = defLayerGroup.getAttribute('transform-origin');

  if (origin) frame.setAttribute('transform-origin', origin);

  frame.append(...copies);

  return [frame];
};

/** The definition layer group an instance group on `layerName` is built from */
export const getDefLayerGroup = (def: Element, layerName: null | string | undefined): null | SVGGElement => {
  const groups = getDefLayerGroups(def);

  if (!layerName) return null;

  const displayName = toDisplayLayerName(layerName);

  return groups.find((group) => toDisplayLayerName(group.getAttribute(SymbolAttr.defLayer)!) === displayName) ?? null;
};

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

/** The name of the canvas layer an instance part is on */
export const getPartLayerName = (part: Element): null | string =>
  part.closest('g.layer')?.querySelector(':scope > title')?.textContent ?? null;

/**
 * The parts of an instance on several layers share a cross-layer group id, the innermost one of each
 * part, which makes them one object for selection, alignment and nesting (docs/prd/symbol.md §5.4).
 * Returns that id, or null when the instance has one part or its parts are not linked.
 */
export const getInstanceGroupId = (parts: Element[]): null | string => {
  if (parts.length < 2) return null;

  const id = getGroupIds(parts[0]).at(-1);

  if (!id || !parts.every((part) => getGroupIds(part).at(-1) === id)) return null;

  const members = getGroupMembers(id);

  return members.length === parts.length && members.every((member) => parts.includes(member)) ? id : null;
};

/** Gives the parts of one instance a shared innermost cross-layer group id, unless they have one */
export const linkInstanceParts = (parts: Element[], batchCmd?: IBatchCommand): void => {
  if (parts.length < 2 || getInstanceGroupId(parts)) return;

  const id = newGroupId();

  parts.forEach((part) => {
    const old = part.getAttribute(GROUP_IDS_ATTR);

    setGroupIds(part, [...getGroupIds(part), id]);
    batchCmd?.addSubCommand(new history.ChangeElementCommand(part, { [GROUP_IDS_ATTR]: old }));
  });
};

const removePart = (part: Element, batchCmd: IBatchCommand): void => {
  const { nextSibling, parentNode } = part;

  // a template that never entered the document
  if (!parentNode) return;

  part.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(part, nextSibling!, parentNode!));
};

/**
 * Makes the parts of one instance match the layers of its definition (docs/prd/symbol.md §5.1): one
 * part per definition layer group, on the canvas layer of that name, filled with fresh copies of the
 * content. A part is replaced whole, which keeps the commands to one remove and one insert however
 * much content it has. Missing parts are made like the first part (transform, offsets, groups);
 * parts on layers the definition no longer has, or a second part on one layer, are removed.
 *
 * @param parts the current parts; the first one is the template of new parts
 * @returns the parts, in the order of the definition layer groups
 */
export const syncInstanceParts = (parts: SVGGElement[], def: Element, batchCmd: IBatchCommand): SVGGElement[] => {
  const [template] = parts;
  const remaining = new Set(parts);
  const result: SVGGElement[] = [];

  if (!template) return result;

  // A fresh template is detached. A rebuild can also run on instances of an inactive canvas.
  const { activeCanvasId, canvases } = useCanvasesStore.getState();
  const owner = template.closest('g.layer');
  const canvasId = owner ? getGroupCanvasId(owner, canvases[0].id) : activeCanvasId;

  getDefLayerGroups(def).forEach((defLayerGroup) => {
    const source = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
    const layerName = symbolLayerKey(source, canvasId);
    const existing = parts.find((part) => {
      const slot = part.getAttribute(SymbolAttr.slot);

      return remaining.has(part) && (slot ? slot === source : getPartLayerName(part) === layerName);
    });

    if (existing) {
      const replacement = existing.cloneNode(false) as SVGGElement;

      remaining.delete(existing);
      fillInstanceGroup(replacement, defLayerGroup);
      existing.parentNode!.insertBefore(replacement, existing);
      removePart(existing, batchCmd);
      batchCmd.addSubCommand(new history.InsertElementCommand(replacement));
      result.push(replacement);

      return;
    }

    const layer = ensureSymbolLayer(source, batchCmd, canvasId);

    if (!layer) return;

    const part = template.cloneNode(false) as SVGGElement;

    part.removeAttribute(SymbolAttr.slot);
    part.id = svgCanvas.getNextId();
    copyGroupIds(template, part);
    fillInstanceGroup(part, defLayerGroup);
    layer.appendChild(part);
    batchCmd.addSubCommand(new history.InsertElementCommand(part));
    result.push(part);
  });

  remaining.forEach((part) => removePart(part, batchCmd));
  linkInstanceParts(result, batchCmd);
  result.forEach((part) => updateCopyColor(part));

  return result;
};

/**
 * Places a new instance of `def` (docs/prd/symbol.md S9, S12): one part per definition layer, on the
 * canvas layers of the same names, all with `transform`.
 */
export const placeInstance = (
  def: Element,
  { instanceId, transform, vtOffset }: { instanceId: string; transform: string; vtOffset?: number },
  batchCmd: IBatchCommand,
): SVGGElement[] => {
  const template = createInstanceGroup({ defId: def.getAttribute(SymbolAttr.def)!, instanceId, transform });

  if (vtOffset) template.setAttribute(SymbolAttr.vtOffset, String(vtOffset));

  // the template is not in the document: syncInstanceParts finds no part on any layer and makes all
  return syncInstanceParts([template], def, batchCmd);
};
