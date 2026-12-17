import { BatchCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import {
  CUSTOM_PRESET_CONSTANT,
  getData,
  initLayerConfig,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { PastePlan } from './plan';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

interface Selection {
  current: string;
  elements: SVGElement[];
  layers: string[];
}

const select = ({ current, elements, layers }: Selection): void => {
  if (elements.length) selectionManager.multiSelect(elements);

  layerManager.setSelectedLayers(layers, current);
};

const freshObject = (source: SVGElement): SVGElement => {
  const clone = source.cloneNode(true) as SVGElement;

  clone.id = svgCanvas.getNextId();
  clone.querySelectorAll('[id]').forEach((node) => {
    node.id = svgCanvas.getNextId();
  });

  return clone;
};

/** No async work between creating the first layer and publishing the one history step. */
export const commitPaste = (plan: PastePlan): 'failed' | 'incomplete' | BatchCommand => {
  const batch = new BatchCommand('Paste with Layers');
  const canvas = layerManager.getActiveCanvasId();
  const before: Selection = {
    current: layerManager.getCurrentLayerName(),
    elements: [...selectionManager.getSelectedElements(true)],
    layers: [...layerManager.getSelectedLayers()],
  };
  const after: Selection = { current: '', elements: [], layers: [] };

  try {
    selectionManager.clearSelection();

    // Each InsertElementCommand owns its entire subtree. Redo never consults the clipboard.
    for (const { color, items, settings, target } of [...plan.layers].reverse()) {
      const layer = layerManager.createLayer(target, { parentCmd: batch });

      if (!layer || layer.getDisplayName() !== target) throw new Error('Layer name changed');

      const group = layer.getGroup();

      initLayerConfig(group);
      layer.setColor(color);
      updateLayerColorFilter(group);
      writeDataLayer(group, 'configName', CUSTOM_PRESET_CONSTANT);

      for (const key of ['power', 'speed', 'dpi', 'repeat'] as const) {
        writeDataLayer(group, key, settings[key]);

        if (getData(group, key) !== settings[key]) throw new Error('Layer settings changed');
      }

      const copies = items.map(({ element }) => freshObject(element));

      layer.appendChildren(copies);

      if (copies.some((item) => item.parentNode !== group)) throw new Error('Incomplete layer');

      after.layers.unshift(layer.getName());
      after.elements.push(...copies);
    }

    after.current = after.layers[0];
    select(after);
    svgCanvas.call('changed', after.elements);
  } catch (error) {
    console.warn('Failed to paste layers', error);

    try {
      selectionManager.clearSelection();
      batch.unapply();
      layerManager.resync();
      select(before);

      return 'failed';
    } catch (rollbackError) {
      console.error('Failed to restore layers', rollbackError);

      return 'incomplete';
    }
  }

  // The central Undo/Redo handler resyncs the active canvas just after onAfter returns.
  batch.onAfter = () => {
    const revision = undoManager.getRevision();

    queueMicrotask(() => {
      if (undoManager.getRevision() !== revision || layerManager.getActiveCanvasId() !== canvas) return;

      const next = after.elements[0].isConnected ? after : before;

      if (next.elements.every((item) => item.isConnected)) select(next);
    });
  };
  undoManager.addCommandToHistory(batch);

  return batch;
};
