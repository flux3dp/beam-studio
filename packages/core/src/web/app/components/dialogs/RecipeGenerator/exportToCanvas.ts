import type { CutLayer } from '@core/app/components/Generators/cutSettingsNotice';
import { showCutSettingsNotice } from '@core/app/components/Generators/cutSettingsNotice';
import NS from '@core/app/constants/namespaces';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import { exportPathsToSvgCanvas } from '@core/helpers/generator/exportPaths';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { LAYER_COLORS } from './constants';
import type { RecipeBuild, RecipeId } from './types';

const ORIGIN = { x: 0, y: 0 };

const toPathElement = (d: string, filled: boolean): SVGPathElement => {
  const path = document.createElementNS(NS.SVG, 'path') as SVGPathElement;

  path.setAttribute('d', d);
  path.setAttribute('fill', filled ? '#000' : 'none');
  path.setAttribute('stroke', filled ? 'none' : '#000');

  return path;
};

const addLayer = async (
  name: string,
  hexCode: string,
  paths: SVGPathElement[],
  batchCmd: IBatchCommand,
): Promise<{ created: SVGPathElement[]; layer: CutLayer }> => {
  const layer = createLayer(name, { hexCode, parentCmd: batchCmd });

  // new paths go into the current layer
  layerManager.setSelectedLayers([layer.name]);

  const created = await exportPathsToSvgCanvas(paths, ORIGIN, batchCmd);

  if (created.length !== paths.length) throw new Error(`Only ${created.length} of ${paths.length} paths were added`);

  return { created, layer: { element: layer.layer, name: layer.name } };
};

/** What the user had selected, to put back when an import is rolled back */
const captureSelection = () => {
  const selected = [...selectionManager.getSelectedElements()];
  const tempGroup = selected.length === 1 && selectionManager.isTempGroup(selected[0]) ? selected[0] : null;
  const elements = tempGroup ? (Array.from(tempGroup.children) as SVGElement[]) : selected;
  const layers = [...layerManager.getSelectedLayers()];
  const currentLayer = layerManager.getCurrentLayerName();

  return () => {
    const survivors = elements.filter((element) => element.isConnected);

    if (survivors.length > 0) {
      selectionManager.selectOnly(survivors, true);

      if (tempGroup && survivors.length > 1) selectionManager.tempGroupSelectedElements();
    } else {
      selectionManager.clearSelection();
    }

    layerManager.setSelectedLayers(
      layers.filter((name) => layerManager.hasLayer(name)),
      currentLayer,
    );
  };
};

let isImporting = false;

/**
 * Adds a build to the canvas as one undo step: an engrave layer (when there is something to engrave)
 * and then a cut layer, each with a unique name, placed in view as one piece and selected together. On
 * any failure the partial import is rolled back, the previous selection and current layer come back,
 * and the error is rethrown. Returns false without doing anything while another import is running.
 */
const importRecipeBuildUnlocked = async (recipe: RecipeId, build: RecipeBuild): Promise<boolean> => {
  if (isImporting) return false;

  isImporting = true;

  try {
    const { layers: tLayers } = i18n.lang.recipe_generator[recipe];
    const batchCmd = new history.BatchCommand(`Import ${recipe}`);
    const restoreSelection = captureSelection();
    const created: SVGPathElement[] = [];
    let cutLayer: CutLayer;

    try {
      if (build.engrave.length > 0) {
        const engrave = build.engrave.map((d) => toPathElement(d, true));

        created.push(...(await addLayer(tLayers.engrave, LAYER_COLORS.engrave, engrave, batchCmd)).created);
      }

      const cut = await addLayer(
        tLayers.cut,
        LAYER_COLORS.cut,
        build.cut.map((d) => toPathElement(d, false)),
        batchCmd,
      );

      created.push(...cut.created);
      cutLayer = cut.layer;
      // every part moves by one offset, so the engraving stays inside its outline
      placeNewContent(created, batchCmd);
    } catch (error) {
      batchCmd.unapply();
      layerManager.resync();
      restoreSelection();
      throw error;
    }

    undoManager.addCommandToHistory(batchCmd);
    selectionManager.selectOnly(created, true);
    selectionManager.tempGroupSelectedElements();
    showCutSettingsNotice([cutLayer]);

    return true;
  } finally {
    isImporting = false;
  }
};

// an insert that awaits keeps the canvas it started on: no canvas can be shown until it is done
export const importRecipeBuild = (
  ...args: Parameters<typeof importRecipeBuildUnlocked>
): ReturnType<typeof importRecipeBuildUnlocked> => withCanvasLocked(() => importRecipeBuildUnlocked(...args));
