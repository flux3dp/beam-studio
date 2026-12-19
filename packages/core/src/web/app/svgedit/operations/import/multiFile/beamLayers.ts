import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { FIRST_CANVAS_ID } from '@core/app/svgedit/canvases/constants';
import { getGroupCanvasId } from '@core/app/svgedit/canvases/registry';
import { getLayerGroupDisplayName, sanitizeDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { attributeMap, getData, innerEngravingConfigKeys } from '@core/helpers/layer/layer-config-helper';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';

import type { MultiFileOptions } from './types';

// Config values are typed by the same reader as the panel. The saved order or spelling of
// numbers (20 and 20.0), colour curves and angle map entries must not split equivalent layers.
const canonical = (_key: string, value: unknown) => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
  }

  return value;
};

interface LayerGroup {
  first: SVGGElement;
  name: string;
  votes: Map<string, number>;
}

/** Decide winners before placement: sorting by area must never affect name or setting priority. */
export const planBeamLayers = (layers: SVGGElement[], mergeBy: MultiFileOptions['mergeBy']) => {
  const groups = new Map<string, LayerGroup>();
  const plan = new Map<SVGGElement, LayerGroup>();

  // Label, palette and library provenance can differ even when all the actual settings match.
  const excluded = new Set<ConfigKey>(['color', 'configName', 'materialId', 'presetId', ...innerEngravingConfigKeys]);
  const keys = (Object.keys(attributeMap) as ConfigKey[]).filter((key) => !excluded.has(key));

  for (const layer of layers) {
    const canvasId = getGroupCanvasId(layer, FIRST_CANVAS_ID);
    const name = sanitizeDisplayLayerName(getLayerGroupDisplayName(layer, canvasId));
    const value = mergeBy === 'name' ? name : keys.map((key) => getData(layer, key));
    const opacity = layer.getAttribute('opacity')?.trim() || '1';

    // Never turn a hidden layer, reference, disabled pass or print into a live laser pass.
    const key = JSON.stringify(
      [
        layer.getAttribute('display') === 'none',
        layer.getAttribute('data-lock') === 'true',
        Number.isFinite(Number(opacity)) ? Number(opacity) : opacity,
        layer.matches('[data-ref="1"],[data-ref="true"]'),
        getData(layer, 'repeat') === 0,
        laserModules.has(getData(layer, 'module')!),
        value,
      ],
      canonical,
    );
    const group = groups.get(key) ?? { first: layer, name, votes: new Map<string, number>() };

    group.votes.set(name, (group.votes.get(name) ?? 0) + 1);
    groups.set(key, group);
    plan.set(layer, group);
  }

  for (const group of groups.values()) {
    // Map keeps each name's first appearance. A tied count leaves the earlier name in place.
    for (const [name, count] of group.votes) {
      if (count > group.votes.get(group.name)!) group.name = name;
    }
  }

  return plan;
};
