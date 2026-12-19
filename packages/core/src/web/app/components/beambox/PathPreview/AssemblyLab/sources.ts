import { fullColorModules, type LayerModuleType, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { getGroupIds } from '@core/app/svgedit/group/crossLayerGroup';

import { defaultTint, finishes, getFinish, tints } from '../ObjectPreview/materials';
import type { Matrix, Outline } from '../ObjectPreview/types';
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

// Avoid getCTM on the hidden canvases. Read each SVG transform without consolidating the live list.
function transform(node: Element, parent: DOMMatrix) {
  let result = parent;
  const list = (node as SVGGraphicsElement).transform?.baseVal;

  for (let i = 0; list && i < list.numberOfItems; i++) result = result.multiply(list.getItem(i).matrix);

  return result;
}

// The mapping belongs to the viewport, not each outline. A <use> can
// override its target viewport size, but the viewBox must apply only once.
function viewport(node: Element, base: DOMMatrix, instance?: Element) {
  const offset = base.translate(
    Number.parseFloat(node.getAttribute('x') || '0'),
    Number.parseFloat(node.getAttribute('y') || '0'),
  );
  const view = (node as SVGSVGElement | SVGSymbolElement).viewBox?.baseVal;

  if (!view?.width || !view.height) return offset;

  const { height, width, x: left, y: top } = view;
  const w = Number.parseFloat(instance?.getAttribute('width') || node.getAttribute('width') || '0');
  const h = Number.parseFloat(instance?.getAttribute('height') || node.getAttribute('height') || '0');

  if (!(w > 0 && h > 0)) return offset;

  const ratio = node.getAttribute('preserveAspectRatio')?.trim() || 'xMidYMid meet';

  if (ratio.startsWith('none')) {
    offset.scaleSelf(w / width, h / height);
  } else {
    const k = ratio.includes('slice') ? Math.max(w / width, h / height) : Math.min(w / width, h / height);
    const x = ratio.includes('xMin') ? 0 : ratio.includes('xMax') ? 1 : 0.5;
    const y = ratio.includes('YMin') ? 0 : ratio.includes('YMax') ? 1 : 0.5;

    offset.translateSelf(x * (w - width * k), y * (h - height * k)).scaleSelf(k);
  }

  return offset.translateSelf(-left, -top);
}

function hidden(node: Element) {
  const style = (node as SVGElement).style;
  const opacity = style?.opacity || node.getAttribute('opacity');

  return (
    node.matches('[display="none"],[visibility="hidden"],[data-stl],[data-bitmap-instance]') ||
    style?.display === 'none' ||
    style?.visibility === 'hidden' ||
    (!!opacity && Number.parseFloat(opacity) <= 0)
  );
}

interface Paint {
  dashed?: boolean;
  fill?: string;
  stroke?: string;
  wire?: boolean;
}

export async function collectSources(root: Element, canvasIds: string[], signal: AbortSignal): Promise<Source[]> {
  const layers = Array.from(root.children).filter((el): el is SVGGElement => el.matches('g.layer'));
  const sources: Source[] = [];
  let start = performance.now();
  let budget = 45000;
  let bytes = 0;
  const pause = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    if (signal.aborted) throw signal.reason ?? new DOMException('Assembly cancelled', 'AbortError');

    start = performance.now();
  };

  async function read(node: Element, base: DOMMatrix, paint: Paint, result: Outline[], level = 0, instance?: Element) {
    if (--budget < 0 || level > 64) throw new RangeError('Excessive assembly tree');

    if (performance.now() - start >= 6) await pause();

    if (
      hidden(node) ||
      node.matches('defs,mask,clipPath,pattern,marker,title,desc,text,image,filter,[clip-path],[mask]')
    ) {
      return;
    }

    const style = (node as SVGElement).style;
    const fill = style?.fill || node.getAttribute('fill') || paint.fill;
    const stroke = style?.stroke || node.getAttribute('stroke') || paint.stroke;
    const pattern = style?.strokeDasharray || node.getAttribute('stroke-dasharray');
    const dashed = pattern ? pattern !== 'none' : paint.dashed;
    const wire = paint.wire || node.getAttribute('data-wireframe') === 'true';
    const matrix = transform(node, base);

    if (node.localName === 'use') {
      const ref = node.getAttribute('href') ?? node.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

      if (!ref?.startsWith('#')) return;

      let target = root.ownerDocument.getElementById(ref.slice(1));
      const original = target?.getAttribute('data-origin-symbol');

      if (original) target = root.ownerDocument.getElementById(original);

      if (!target) return;

      const offset = matrix.translate(
        Number.parseFloat(node.getAttribute('x') || '0'),
        Number.parseFloat(node.getAttribute('y') || '0'),
      );

      await read(target, offset, { dashed, fill, stroke, wire }, result, level + 1, node);

      return;
    }

    if (node.matches('g,svg,symbol,a')) {
      const local = node.localName === 'svg' || node.localName === 'symbol' ? viewport(node, matrix, instance) : matrix;

      for (const child of node.children) await read(child, local, { dashed, fill, stroke, wire }, result, level + 1);

      return;
    }

    if (!node.matches(dashShapes) || node.localName === 'line' || dashed) return;

    const computed = getComputedStyle(node);
    const solid = fill ?? computed.fill;
    const filled =
      solid !== 'none' && solid !== 'transparent' && computed.fillOpacity !== '0' && !/^rgba\(.+, 0\)$/.test(solid);

    const ink = stroke ?? computed.stroke;

    if (
      !wire &&
      (filled ||
        ink === 'none' ||
        ink === 'transparent' ||
        /^rgba\(.+, 0\)$/.test(ink) ||
        computed.strokeOpacity === '0')
    ) {
      return;
    }

    const { a, b, c, d, e, f } = matrix;
    const path = shapePath(node);

    bytes += path.length;

    if (bytes > 12000000 || path.length > 2000000) throw new RangeError('Excessive assembly paths');

    if (path) result.push({ d: path, matrix: [a, b, c, d, e, f] as Matrix });
  }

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
      outlines,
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
          outlines,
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
