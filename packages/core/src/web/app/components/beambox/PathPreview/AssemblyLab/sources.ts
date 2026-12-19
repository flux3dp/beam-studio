import { fullColorModules, type LayerModuleType, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { getGroupIds } from '@core/app/svgedit/group/crossLayerGroup';

import { defaultTint, finishes, getFinish, tints } from '../ObjectPreview/materials';
import type { Outline } from '../ObjectPreview/types';
import { createOutlineReader, hidden, transform } from '../outlineReader';
import { hasPreviewPower } from '../previewLayer';

import { readBoxKits } from './boxKit';
import { readRecipeKits } from './recipeKit';
import type { CutLayer, Source, Stock } from './types';

function stockOf(layer: SVGGElement): null | Stock {
  const key = layer.getAttribute('data-configName') ?? '';
  const preset = presetNames[key];
  const moduleId = Number(layer.getAttribute('data-module')) as LayerModuleType;

  if (
    layer.matches('[data-ref="1"],[data-ref="true"],[data-fullcolor="1"]') ||
    layer.getAttribute('data-template-score') === '1' ||
    fullColorModules.has(moduleId) ||
    UVModules.has(moduleId) ||
    ['engraving', 'printing'].includes(preset?.preset ?? '')
  ) {
    return null;
  }

  const material = getFinish(preset?.material);
  const color = material === 'acrylic' ? tints[defaultTint(key)] : finishes[material].color;

  return { color, material, thickness: preset?.thicknessMm ?? 3 };
}

export async function collectSources(root: Element, canvasIds: string[], signal: AbortSignal): Promise<Source[]> {
  const layers = Array.from(root.children).filter((el): el is SVGGElement => el.matches('g.layer'));
  const sources: Source[] = [];
  const { read } = createOutlineReader(signal);
  const used = new Set<SVGGElement>();
  const enabled = (layer: SVGGElement) =>
    hasPreviewPower(layer) && !hidden(layer) && layer.getAttribute('data-repeat') !== '0' && Boolean(stockOf(layer));

  const recipes = await readRecipeKits(layers.filter(hasPreviewPower), canvasIds, async (path, layer) => {
    if (!stockOf(layer) || layer.getAttribute('data-repeat') === '0') return null;

    const outlines: Outline[] = [];
    const base = transform(path.parentElement ?? layer, new DOMMatrix().scale(0.1));

    await read(
      path,
      base,
      {
        fill: layer.getAttribute('fill') ?? undefined,
        stroke: layer.getAttribute('stroke') ?? undefined,
      },
      { outlines },
    );

    return outlines[0] ?? null;
  });

  for (const kit of recipes) {
    if (!kit.layers.some(enabled)) continue;

    kit.layers.forEach((layer) => used.add(layer));
    sources.push(...kit.sources);
  }

  for (const canvasId of canvasIds) {
    const scope = layers.filter((layer) => (layer.getAttribute('data-canvas-id') || canvasIds[0]) === canvasId);
    const groups = new Map<string, Source>();
    const atStart = sources.length;

    for (const kit of readBoxKits(scope.filter(hasPreviewPower), canvasId)) {
      if (!kit.layers.some(enabled)) continue;

      kit.layers.forEach((layer) => used.add(layer));
      for (const face of kit.faces) {
        sources.push({
          canvasId,
          group: false,
          id: canvasId + '/box/' + kit.id + '/' + face.id,
          kit: {
            id: canvasId + '/' + kit.id,
            name: kit.name,
            pose: { position: face.position, rotation: face.rotation },
          },
          layers: [
            { color: finishes.wood.color, material: 'wood', outlines: face.outlines, thickness: face.thickness },
          ],
          name: face.name,
        });
      }
    }

    for (const [n, layer] of scope.entries()) {
      if (used.has(layer) || !enabled(layer)) continue;

      const stock = stockOf(layer)!;
      const name =
        layer.getAttribute('data-layer-verbal-name') || layer.querySelector('title')?.textContent?.split('@@')[0] || '';
      const base = transform(layer, new DOMMatrix().scale(0.1));
      const byGroup = new Map<string, CutLayer>();
      let index = 0;

      for (const item of layer.children) {
        if (!item.matches(dashShapes + ',use,g,svg')) continue;

        const outer = getGroupIds(item)[0];
        const group = !!outer || item.localName === 'g';
        const key = outer ? 'cross-' + outer : group ? n + '/g' + index : 'layer-' + n;

        index++;

        const outlines: Outline[] = [];

        await read(
          item,
          base,
          { fill: layer.getAttribute('fill') ?? undefined, stroke: layer.getAttribute('stroke') ?? undefined },
          { outlines },
        );

        if (!outlines.length) continue;

        let source = groups.get(key);
        let sheet = byGroup.get(key);

        if (!source) {
          source = { canvasId, group, id: canvasId + '/' + key, layers: [], name };
          sources.push(source);
          groups.set(key, source);
        }

        if (!sheet) {
          sheet = { ...stock, outlines: [] };
          source.layers.push(sheet);
          byGroup.set(key, sheet);
        }

        sheet.outlines.push(...outlines);
      }
    }

    if (sources.length === atStart && !sources.some((source) => source.canvasId === canvasId)) return [];
  }

  return sources;
}
