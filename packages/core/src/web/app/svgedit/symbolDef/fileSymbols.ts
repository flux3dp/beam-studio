import { v4 as uuid } from 'uuid';

import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { deleteElements } from '@core/app/svgedit/operations/delete';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { showUnavailableLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { symbolLayerKey } from './canvasLayers';
import { getDefLayerNames, getInstanceGroups, getSymbolDef } from './getters';
import { getPlacementTransform, placeInstance } from './instance';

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
 * Places a new instance of `defId` with its base point at `point` (the view center by default): one
 * part per definition layer, on the canvas layer of that name (docs/prd/symbol.md S12).
 *
 * @returns the parts, `instance` being the first one
 */
export const insertSymbolInstance = (
  defId: string,
  point = getViewCenter(),
): null | { cmd: IBatchCommand; instance: SVGGElement; parts: SVGGElement[] } => {
  const def = getSymbolDef(defId);

  if (!def || isInnerEngravingActive()) return null;

  const names = getDefLayerNames(def);

  if (!names.length) return null;

  // Resolve every part on the active canvas before creating any of the missing layers.
  for (const source of names) {
    const name = symbolLayerKey(source);
    const layer = layerManager.getLayerElementByName(name);

    if (layer?.matches('[display="none"], [data-lock="true"]')) {
      showUnavailableLayer(name);

      return null;
    }
  }

  const batchCmd = new history.BatchCommand('Insert Symbol');
  const parts = placeInstance(
    def,
    { instanceId: uuid(), transform: getPlacementTransform(point.x, point.y) },
    batchCmd,
  );

  if (!parts.length) return null;

  return { cmd: batchCmd, instance: parts[0], parts };
};

/** Selects the parts of one instance: several parts are one object, held by the temporary group */
export const selectInstanceParts = (parts: SVGGElement[]): void => {
  if (parts.length > 1) selectionManager.multiSelect(parts);
  else selectionManager.selectOnly(parts, true);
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
