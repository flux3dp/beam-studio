import type { CutLayer } from '@core/app/components/Generators/cutSettingsNotice';
import { showCutSettingsNotice } from '@core/app/components/Generators/cutSettingsNotice';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import placeNewContent from '@core/app/svgedit/operations/placeNewContent';
import selectionManager from '@core/app/svgedit/selection';
import { exportPathsToSvgCanvas, pathItemToSvgPath } from '@core/helpers/generator/exportPaths';
import i18n from '@core/helpers/i18n';
import { createLayer } from '@core/helpers/layer/layer-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { EXPORT_COLORS } from './constants';
import type { StampShape } from './types';
import useStampStore from './useStampStore';

const exportLayer = async (
  name: string,
  hexCode: string,
  paths: SVGElement[],
  shape: StampShape,
  sizeRatio: number,
  batchCmd: IBatchCommand,
  cutLayers?: CutLayer[],
): Promise<SVGGraphicsElement[]> => {
  const layer = createLayer(name, { hexCode, parentCmd: batchCmd });

  cutLayers?.push({ element: layer.layer, name: layer.name });
  layerManager.setSelectedLayers([layer.name]);

  const guides = Array.from(shape.lettering?.values() ?? []).flatMap(({ guide }) => (guide ? [guide] : []));

  return exportPathsToSvgCanvas(paths, shape.bounds, batchCmd, sizeRatio, guides);
};

/**
 * Exports the current stamp to the canvas as two layers, placed in view as one piece (placeNewContent):
 * - engrave: frames + editable lettering (filled)
 * - outline: the outer contour of the outermost frame (cut)
 * A stamp face is a mirror image, so `flipHorizontal` mirrors the geometry here, not in the preview.
 * Every created element is selected afterwards so the import can be moved as one piece.
 */
const exportToCanvasUnlocked = async (): Promise<void> => {
  const { shape, sizeRatio, state } = useStampStore.getState();

  if (!shape || !state) throw new Error('No template selected');

  if (shape.missingText) throw new Error(i18n.lang.recipe_generator.errors.font_unavailable);

  const { layers: tLayers } = i18n.lang.stamp_generator;
  const batchCmd = new history.BatchCommand('Export Stamp');
  const flip = () => state.flipHorizontal && shape.group.scale(-1, 1, shape.bounds.center);

  flip();

  const engravePaths = shape.engrave.map((item) => {
    const source = shape.lettering?.get(item);

    if (source && source.bounds.width > 0 && source.bounds.height > 0) {
      // Recover the fit, border inset and optional mirror from the final preview bounds.
      const { bounds, text } = source;
      const clone = text.cloneNode(true) as SVGTextElement;
      const target = item.bounds;
      const sx = ((state.flipHorizontal ? -1 : 1) * target.width) / bounds.width;
      const sy = target.height / bounds.height;
      const tx = (state.flipHorizontal ? target.right : target.left) - sx * bounds.x;
      const ty = target.top - sy * bounds.y;

      clone.setAttribute('transform', `matrix(${sx} 0 0 ${sy} ${tx} ${ty})`);

      return clone;
    }

    const path = pathItemToSvgPath(item);

    path.setAttribute('fill', '#000');
    path.setAttribute('stroke', 'none');

    return path;
  });

  const cutPath = pathItemToSvgPath(shape.cut);

  flip(); // path data is captured; restore the preview's orientation before any await

  // only the outline is cut
  const cutLayers: CutLayer[] = [];
  const createdElements = [
    ...(await exportLayer(tLayers.engrave, EXPORT_COLORS.engrave, engravePaths, shape, sizeRatio, batchCmd)),
    ...(await exportLayer(tLayers.outline, EXPORT_COLORS.outline, [cutPath], shape, sizeRatio, batchCmd, cutLayers)),
  ];

  // both layers move by one offset, so the outline stays around the engraving
  if (createdElements.length > 0) placeNewContent(createdElements, batchCmd);

  if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

  if (createdElements.length > 0) {
    selectionManager.selectOnly(createdElements, true);
    selectionManager.tempGroupSelectedElements();
    showCutSettingsNotice(cutLayers);
  }
};

// an insert that awaits keeps the canvas it started on: no canvas can be shown until it is done
export const exportToCanvas = (
  ...args: Parameters<typeof exportToCanvasUnlocked>
): ReturnType<typeof exportToCanvasUnlocked> => withCanvasLocked(() => exportToCanvasUnlocked(...args));
