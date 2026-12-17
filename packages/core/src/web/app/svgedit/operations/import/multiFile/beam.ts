import { laserModules, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { layerColorPalette } from '@core/app/constants/layerColorPalette';
import { getSupportedModules } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import type { Layer } from '@core/app/svgedit/layer/layer';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { remapOriginalLayers } from '@core/app/svgedit/layer/layerNames';
import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import { unlinkInstanceGroup } from '@core/app/svgedit/symbolDef/unlinkSymbol';
import updateCopyColor from '@core/app/svgedit/symbolDef/updateCopyColor';
import findDefs from '@core/app/svgedit/utils/findDef';
import normalizeLayerColor from '@core/helpers/color/normalizeLayerColor';
import updateLayerColorFilter from '@core/helpers/color/updateLayerColorFilter';
import { attributeMap, clampLayerConfigLimits, getData, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getDefaultModule, getPrintingModule } from '@core/helpers/layer-module/layer-module-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { BeamDesign } from './beamArtwork';
import { artworkOf } from './beamArtwork';
import { planBeamLayers } from './beamLayers';
import type { MultiFileOptions } from './types';

export type { BeamDesign } from './beamArtwork';
export { readBeamDesigns } from './beamArtwork';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const copySettings = (source: SVGGElement, target: SVGGElement) => {
  for (const attr of [...Object.values(attributeMap), 'display', 'opacity', 'data-lock']) {
    const value = source.getAttribute(attr);

    if (value !== null) target.setAttribute(attr, value);
  }

  target.setAttribute('data-color', normalizeLayerColor(source.getAttribute('data-color')) ?? layerColorPalette[0].hex);

  // Only adapt this new layer to the current machine. Never switch workareas, rewrite existing
  // layers, or turn a printing operation into a laser pass.
  const module = getData(source, 'module')!;

  if (!getSupportedModules(useDocumentStore.getState().workarea).includes(module)) {
    const fallback = printingModules.has(module) ? getPrintingModule() : laserModules.has(module) && getDefaultModule();

    if (!fallback) throw new Error('Incompatible BEAM layer module');

    writeDataLayer(target, 'module', fallback, { shouldApplyModuleBaseConfig: false });
  }

  clampLayerConfigLimits(target);
  updateLayerColorFilter(target);
};

/**
 * Plan from file order, then insert in placement order. Only layers created by this batch on
 * the same sheet can be combined. Their insertion commands capture the complete subtrees,
 * including subsequent additions, transforms and colour changes, as a single undoable edit.
 */
export const createBeamInserter = (designs: BeamDesign[], mergeBy: MultiFileOptions['mergeBy']) => {
  const plan = planBeamLayers(
    designs.flatMap((design) => design.layers).filter((layer) => artworkOf(layer).length),
    mergeBy,
  );
  const sheets = new Map<string, Map<SVGGElement, Layer>>();

  return (design: BeamDesign, parentCmd: IBatchCommand): SVGElement[] => {
    const id = layerManager.getActiveCanvasId();
    const sheet = sheets.get(id) ?? new Map<SVGGElement, Layer>();
    const names = new Map<string, string>();
    const targets = new Map<SVGGElement, Layer>();
    const elements: SVGElement[] = [];

    sheets.set(id, sheet);
    for (const def of design.defs) {
      findDefs().appendChild(def);
      parentCmd.addSubCommand(new history.InsertElementCommand(def));
    }

    for (const layer of design.layers) {
      const group = plan.get(layer);

      if (!group) continue;

      const { first, name } = group;
      let target = sheet.get(first);

      if (!target) {
        const created = layerManager.createLayer(name, { parentCmd });

        if (!created) throw new Error('Cannot create import layer');

        copySettings(first, created.getGroup());
        target = created;
        sheet.set(first, target);
      }

      names.set(layer.querySelector(':scope > title')?.textContent ?? '', target.getName());
      targets.set(layer, target);
    }

    for (const [layer, target] of targets) {
      remapOriginalLayers(layer, (name) => names.get(name) ?? target.getName());

      const artwork = artworkOf(layer);

      target.appendChildren(artwork);
      for (const element of artwork) {
        // As with Duplicate Canvas, definition links cannot follow a changed set of layers.
        if (element.matches(instanceSelector)) unlinkInstanceGroup(element as SVGGElement);

        element.querySelectorAll<SVGGElement>(instanceSelector).forEach(unlinkInstanceGroup);
        element.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea);
        element.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea);
        updateCopyColor(element);
        elements.push(element);
      }
    }

    return elements;
  };
};
