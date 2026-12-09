import { v4 as uuid } from 'uuid';

import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import workareaManager from '@core/app/svgedit/workarea';
import updateElementColor from '@core/helpers/color/updateElementColor';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { SymbolAttr } from './constants';
import { getDefLayerGroups, getInstanceGroups, getSymbolDef } from './getters';
import { createInstanceGroup, fillInstanceGroup, getPlacementTransform } from './instance';

/** The canvas point at the center of what the user currently sees */
export const getViewCenter = (): { x: number; y: number } => {
  const workareaElem = document.getElementById('workarea');
  const svgcontent = document.getElementById('svgcontent') as null | SVGSVGElement;
  const ctm = svgcontent?.getScreenCTM();

  if (workareaElem && ctm) {
    const rect = workareaElem.getBoundingClientRect();
    const point = new DOMPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).matrixTransform(ctm.inverse());

    if (Number.isFinite(point.x) && Number.isFinite(point.y)) return { x: point.x, y: point.y };
  }

  return { x: workareaManager.width / 2, y: workareaManager.height / 2 };
};

/**
 * Places a new instance of `defId` with its base point at `point` (the view center by default), on
 * the layer of the definition (docs/prd/symbol.md S12).
 */
export const insertSymbolInstance = (
  defId: string,
  point = getViewCenter(),
): null | { cmd: IBatchCommand; instance: SVGGElement } => {
  const def = getSymbolDef(defId);
  const defLayerGroup = def ? getDefLayerGroups(def)[0] : undefined;

  if (!defLayerGroup) return null;

  const layerName = defLayerGroup.getAttribute(SymbolAttr.defLayer)!;
  const layer = layerManager.getLayerElementByName(layerName) ?? layerManager.getCurrentLayerElement();

  if (!layer) return null;

  const instance = createInstanceGroup({
    defId,
    instanceId: uuid(),
    transform: getPlacementTransform(point.x, point.y),
  });

  fillInstanceGroup(instance, defLayerGroup);
  layer.appendChild(instance);
  updateElementColor(instance);

  const batchCmd = new history.BatchCommand('Insert Symbol');

  batchCmd.addSubCommand(new history.InsertElementCommand(instance));

  return { cmd: batchCmd, instance };
};

/** Removes a definition and all its instances (docs/prd/symbol.md S12) */
export const deleteSymbolDef = (defId: string): IBatchCommand | null => {
  const def = getSymbolDef(defId);

  if (!def) return null;

  const batchCmd = new history.BatchCommand('Delete Symbol');
  const instances = getInstanceGroups(defId);

  if (instances.length) batchCmd.addSubCommand(deleteElements(instances, true));

  const { nextSibling, parentNode } = def;

  def.remove();
  batchCmd.addSubCommand(new history.RemoveElementCommand(def, nextSibling!, parentNode!));

  return batchCmd;
};
