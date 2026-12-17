import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { withTempGroupsUngrouped } from '@core/app/svgedit/selection/tempGroupFreeScene';

import type { LegacyJob } from './layerTimes';

// Capture before conversion temporarily changes the scene. Native exporters visit topmost first.
export const snapshotLegacyLayers = (): LegacyJob['layers'] => {
  const root = document.getElementById('svgcontent');

  if (!root) return [];

  const scene = withTempGroupsUngrouped(root, useLayerStore.getState().currentLayerName ?? '');
  const selector = `:scope > g.layer${getCanvasLayerSelector()}:not([display="none"]):not([data-repeat="0"])`;
  const layers: LegacyJob['layers'] = [];

  for (const layer of Array.from(scene.querySelectorAll(selector)).reverse()) {
    if (layer.matches('[data-ref="1"],[data-ref="true"]')) continue;

    if (!layer.querySelector(`:is(${dashShapes},image,text,use):not(defs *,symbol *,mask *,clipPath *)`)) continue;

    const name = toDisplayLayerName(layer.querySelector(':scope > title')?.textContent ?? '');
    // Both the FluxGhost SVG factory and Swiftray default to 15% when the attribute is omitted.
    const power = Number(layer.getAttribute('data-strength') ?? 15);

    if (!name.trim() || !(power > 0 && power <= 100)) return [];

    layers.push({ color: layer.getAttribute('data-color') ?? undefined, name, power });
  }

  return layers;
};
