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
import { recipeSheets, recordRecipeKit } from '@core/helpers/generator/recipeKit';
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
 * Adds a build to the canvas as one undo step with numbered engraving and cut layers.
 * Place all pages together and select visible art. On
 * any failure the partial import is rolled back, the previous selection and current layer come back,
 * and the error is rethrown. Returns false without doing anything while another import is running.
 */
const importRecipeBuildUnlocked = async (
  recipe: RecipeId | { title: string },
  build: RecipeBuild,
): Promise<boolean> => {
  if (isImporting) return false;

  isImporting = true;

  try {
    const t = i18n.lang.recipe_generator;
    const tLayers =
      typeof recipe === 'string'
        ? t[recipe].layers
        : {
            cut: `${recipe.title} - ${t.cut}`,
            engrave: `${recipe.title} - ${t.engrave}`,
          };
    const sheets = recipeSheets(build);
    const title = typeof recipe === 'string' ? recipe : recipe.title;
    const batchCmd = new history.BatchCommand(`Import ${title}`);
    const restoreSelection = captureSelection();
    const created: SVGPathElement[] = [];
    const cuts: Array<{ created: SVGPathElement[]; indices: number[]; layer: CutLayer; marks?: SVGGElement }> = [];
    const engravingLayers = new Map<number, SVGGElement>();

    try {
      const hidden: Array<{ created: SVGPathElement[]; layer: CutLayer }> = [];
      const engravings = build.engravePages ?? [build.engrave.map((_, i) => i)];
      const addEngraving = async (i: number) => {
        const indices = engravings[i];

        if (!indices?.length) return;

        const name = sheets.length === 1 ? tLayers.engrave : `${tLayers.engrave} ${i + 1}/${sheets.length}`;
        const marks = indices.map((index) => toPathElement(build.engrave[index], true));
        const layer = await addLayer(name, LAYER_COLORS.engrave, marks, batchCmd);

        engravingLayers.set(i, layer.layer.element);

        if (i === 0) created.push(...layer.created);
        else hidden.push(layer);
      };

      // Preserve the original stacking of a frame caption beneath all its cut sheets.
      if (!build.engravePages) await addEngraving(0);

      // Keep page 1 current, with the same stacking order as Box Generator.
      for (let i = sheets.length - 1; i >= 0; i--) {
        if (build.engravePages) await addEngraving(i);

        const indices = sheets[i];
        const cut = await addLayer(
          sheets.length === 1 ? tLayers.cut : `${tLayers.cut} ${i + 1}/${sheets.length}`,
          LAYER_COLORS.cut,
          indices.map((index) => toPathElement(build.cut[index], false)),
          batchCmd,
        );

        cuts.unshift({ ...cut, indices, marks: engravingLayers.get(i) });
      }

      created.push(...cuts[0].created);

      hidden.push(...cuts.slice(1));

      placeNewContent([...created, ...hidden.flatMap((sheet) => sheet.created)], batchCmd);

      if (build.parts) recordRecipeKit(title, build.parts, cuts);

      for (const { layer } of hidden) {
        const page = layerManager.getLayerByName(layer.name);

        if (!page) throw new Error('Missing cut layer');

        page.setVisible(false, { addToHistory: false });
      }

      if (hidden.length) layerManager.resync();
    } catch (error) {
      batchCmd.unapply();
      layerManager.resync();
      restoreSelection();
      throw error;
    }

    undoManager.addCommandToHistory(batchCmd);
    selectionManager.selectOnly(created, true);
    selectionManager.tempGroupSelectedElements();
    showCutSettingsNotice(cuts.map(({ layer }) => layer));

    return true;
  } finally {
    isImporting = false;
  }
};

// an insert that awaits keeps the canvas it started on: no canvas can be shown until it is done
export const importRecipeBuild = (
  ...args: Parameters<typeof importRecipeBuildUnlocked>
): ReturnType<typeof importRecipeBuildUnlocked> => withCanvasLocked(() => importRecipeBuildUnlocked(...args));
