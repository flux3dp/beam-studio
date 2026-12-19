import type { CutLayer } from '@core/app/components/Generators/cutSettingsNotice';
import { showCutSettingsNotice } from '@core/app/components/Generators/cutSettingsNotice';
import NS from '@core/app/constants/namespaces';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import { dashArray } from '@core/app/svgedit/dashes/pattern';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import { applyBundledFontStyle } from '@core/helpers/fonts/bundledFonts';
import { exportPathsToSvgCanvas } from '@core/helpers/generator/exportPaths';
import { recipeSheets, recordRecipeKit } from '@core/helpers/generator/recipeKit';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { LAYER_COLORS } from './constants';
import type { FontRef, LabelPlacement, RecipeBuild, RecipeId } from './types';

const RECIPE_INK = '#000';
const ORIGIN = { x: 0, y: 0 };

const toPathElement = (d: string, filled: boolean): SVGPathElement => {
  const path = document.createElementNS(NS.SVG, 'path') as SVGPathElement;

  path.setAttribute('d', d);
  path.setAttribute('fill', filled ? RECIPE_INK : 'none');
  path.setAttribute('stroke', filled ? 'none' : RECIPE_INK);

  return path;
};

const toTextElement = ({ angle, size, text, x, y }: LabelPlacement, font: FontRef): SVGTextElement => {
  const elem = document.createElementNS(NS.SVG, 'text');
  const span = document.createElementNS(NS.SVG, 'tspan');

  elem.setAttribute('font-family', `'${font.family}'`);
  elem.setAttribute('font-postscript', font.postscriptName);
  elem.setAttribute('font-size', String(size));
  elem.setAttribute('fill', RECIPE_INK);
  elem.setAttributeNS(NS.XML, 'xml:space', 'preserve');

  if (font.weight) elem.setAttribute('font-weight', String(font.weight));

  if (font.italic) elem.setAttribute('font-style', 'italic');

  if (angle) elem.setAttribute('transform', `rotate(${angle} ${x} ${y})`);

  span.setAttribute('x', String(x));
  span.setAttribute('y', String(y));
  span.textContent = text;
  elem.appendChild(span);

  return elem;
};

const addLayer = async (
  name: string,
  hexCode: string,
  paths: SVGElement[],
  batchCmd: IBatchCommand,
): Promise<{ created: SVGGraphicsElement[]; layer: CutLayer }> => {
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
    if (build.labels && build.font) {
      const { family, italic, postscriptName, weight } = build.font;

      applyBundledFontStyle(postscriptName);
      await document.fonts?.load(`${italic ? 'italic' : 'normal'} ${weight ?? 400} 16px ${JSON.stringify(family)}`);
    }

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
    const created: SVGGraphicsElement[] = [];
    const cuts: Array<{ created: SVGPathElement[]; indices: number[]; layer: CutLayer; marks?: SVGGElement }> = [];
    const engravingLayers = new Map<number, SVGGElement>();

    try {
      const hidden: Array<{ created: SVGGraphicsElement[]; layer: CutLayer }> = [];
      const engravings = build.engravePages ?? [build.engrave.map((_, i) => i)];
      const addEngraving = async (i: number) => {
        const indices = engravings[i];

        if (!indices?.length) return;

        const name = sheets.length === 1 ? tLayers.engrave : `${tLayers.engrave} ${i + 1}/${sheets.length}`;
        const marks = indices.map((index) => {
          const label = build.labels?.[index];

          return label && build.font ? toTextElement(label, build.font) : toPathElement(build.engrave[index], true);
        });
        const layer = await addLayer(name, LAYER_COLORS.engrave, marks, batchCmd);

        engravingLayers.set(i, layer.layer.element);

        if (i === 0) created.push(...layer.created);
        else hidden.push(layer);
      };

      // Preserve the original stacking of a frame caption beneath all its cut sheets.
      if (!build.engravePages) await addEngraving(0);

      if (build.score) {
        const { dash, paths } = build.score;

        if (sheets.length !== 1 || !paths.length || (dash && !dash.every((n) => Number.isFinite(n) && n > 0))) {
          throw new Error('Invalid score geometry');
        }

        const folds = await addLayer(
          `${title} - ${i18n.lang.project_templates.operations.score}`,
          '#1677ff',
          paths.map((d) => toPathElement(d, false)),
          batchCmd,
        );

        // The path importer creates fresh nodes. Style the inserted paths in the same undo batch.
        if (dash) for (const fold of folds.created) fold.setAttribute(dashArray, dash.join(' '));

        created.push(...folds.created);
      }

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

        const paths = cut.created.filter((element): element is SVGPathElement => element.localName === 'path');

        if (paths.length !== indices.length) throw new Error('Unexpected non-path cutting geometry');

        cuts.unshift({ ...cut, created: paths, indices, marks: engravingLayers.get(i) });
      }

      created.push(...cuts[0].created);

      hidden.push(...cuts.slice(1));

      placeNewContent([...created, ...hidden.flatMap((sheet) => sheet.created)], batchCmd);

      if (build.parts) {
        // Folded kits use the canvas-bound template representation to preserve their face poses.
        recordRecipeKit(title, build.parts, cuts, {
          template: build.parts.some((part) => !!part.panels),
          viewDirection: build.viewDirection,
        });
      }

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
