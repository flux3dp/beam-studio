import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { CANVAS_ID_ATTR } from '@core/app/svgedit/canvases/constants';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { LAYER_VERBAL_NAME_ATTR, toDisplayLayerName, toLogicalLayerName } from '@core/app/svgedit/layer/layerNames';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const localAttributes = new Set([CANVAS_ID_ATTR, LAYER_VERBAL_NAME_ATTR, 'data-lock']);

/** Only process settings and paint travel with a symbol. Ownership and visibility stay local. */
export const copySymbolLayerParams = (layer: SVGGElement, source?: Element): void => {
  if (source) {
    for (const { name, value } of Array.from(source.attributes)) {
      if (name.startsWith('data-') && !localAttributes.has(name)) layer.setAttribute(name, value);
    }
  }

  // updateElementColor reads this attribute immediately, before the layer panel mounts.
  if (!layer.getAttribute('data-color')) layer.setAttribute('data-color', layerColorPalette[0].hex);

  updateLayerColorFilter(layer);
};

/** Definitions store a source layer key. Their instances use the display name on their own canvas. */
export const symbolLayerKey = (source: string, canvasId = useCanvasesStore.getState().activeCanvasId): string =>
  toLogicalLayerName(toDisplayLayerName(source), canvasId);

/** Editing stashes its new layers itself. Placement and rebuild include them in the caller's undo step. */
export const ensureSymbolLayer = (
  source: string,
  batchCmd?: IBatchCommand,
  canvasId = useCanvasesStore.getState().activeCanvasId,
): null | SVGGElement => {
  const key = symbolLayerKey(source, canvasId);
  const active = canvasId === useCanvasesStore.getState().activeCanvasId;
  const layer = active ? layerManager.getLayerElementByName(key) : layerManager.getDocumentLayerByName(key)?.getGroup();

  if (layer) return layer;

  const cmd = batchCmd && new history.BatchCommand('Create Symbol Layer');
  const created = layerManager.createLayer(toDisplayLayerName(source), {
    ...(active ? {} : { canvasId }),
    ...(cmd ? { parentCmd: cmd } : { addToHistory: false }),
  });

  if (!created) return null;

  const group = created.getGroup();

  copySymbolLayerParams(group, key === source ? undefined : layerManager.getDocumentLayerByName(source)?.getGroup());

  if (cmd) {
    cmd.onAfter = () => layerManager.resync();
    batchCmd!.addSubCommand(cmd);
  }

  return group;
};
