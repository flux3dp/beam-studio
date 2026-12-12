import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';
import type { SimulationLayer } from '@core/helpers/svg-preprocessing/client';

import type { LayerOptions } from './localVectors';

const inkByColor: Record<string, number> = {
  '#1D1D1B': 3,
  '#009FE3': 0,
  '#9FE3FF': 0,
  '#E2E2E2': 4,
  '#E6007E': 1,
  '#FFED00': 2,
};
const unsupported = (): never => {
  throw new DOMException('Requires the native print exporter', 'NotSupportedError');
};

// Rasterize the isolated SVG as an image, just as layerToImage does. Do not
// call the device APIs or reuse a display-only tint or cached vector bitmap.
export function printLayer(root: Element, layer: Element, options: LayerOptions, repeat: number): SimulationLayer {
  const module = Number(layer.getAttribute('data-module'));
  const four = module === LayerModule.PRINTER_4C;

  if (!(four ? options.model === 'fbm2' : options.model === 'ado1' && module === LayerModule.PRINTER)) {
    return unsupported();
  }

  const read = (name: string, fallback: number, min = 0, max = 500) => {
    const raw = layer.getAttribute('data-' + name) ?? layer.getAttribute('data-' + name.toLowerCase());
    const value = raw == null ? fallback : Number(raw);

    return Number.isFinite(value) && value >= min && value <= max ? value : unsupported();
  };
  const passes = read('multipass', 3, 1, 16);
  const mode = read('halftone', 1, 1, 2);
  const fullColor = four || ['1', 'true'].includes(layer.getAttribute('data-fullcolor') ?? '');
  const channel = fullColor ? -1 : (inkByColor[(layer.getAttribute('data-color') ?? '').toUpperCase()] ?? 3);
  const box = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [left, top, w, h] = box;
  const width = Math.round(w);
  const height = Math.round(h);

  if (
    !Number.isInteger(passes) ||
    !Number.isInteger(mode) ||
    box.length !== 4 ||
    !box.every(Number.isFinite) ||
    !(width > 0 && height > 0 && width <= 16384 && height <= 16384 && width * height <= 20 * 1024 * 1024)
  ) {
    return unsupported();
  }

  const svg = document.createElementNS(NS.SVG, 'svg');

  svg.setAttribute('viewBox', box.join(' '));
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));

  const group = layer.cloneNode(true) as Element;

  if (group.getAttribute('clip-path') === 'url(#scene_mask)') group.removeAttribute('clip-path');

  const defs = document.createElementNS(NS.SVG, 'defs');

  svg.append(defs, group);

  const ids = new Map(Array.from(root.querySelectorAll('[id]'), (e) => [e.id, e]));
  const copied = new Set<string>();
  let budget = 30000;

  // Only pull reachable definitions. Unrelated symbols can contain stale
  // blob URLs and must never participate in a print simulation.
  function inspect(node: Element, depth: number) {
    if (
      depth > 48 ||
      --budget < 0 ||
      node.matches('script,foreignObject,animate,set,animateTransform,[data-stl],[data-point-cloud],image[cmyk="1"]')
    ) {
      unsupported();
    }

    if (
      node.localName === 'style' &&
      node.textContent?.includes('*[data-color]') &&
      node.textContent?.includes('vector-effect: non-scaling-stroke')
    ) {
      // The embedded editor stylesheet also makes imported symbols overflow
      // their viewport. Losing this rule clips remote pieces of large designs.
      const symbol = node.closest('symbol');

      if (symbol && /overflow\s*:\s*visible/.test(node.textContent)) symbol.setAttribute('overflow', 'visible');

      node.remove();

      return;
    }

    if (node.localName === 'style') unsupported();

    if (node.matches('image[filter^="url(#filter#"]')) node.removeAttribute('filter');

    if (node.matches('image')) {
      const href = node.getAttribute('href') || node.getAttributeNS(NS.XLINK, 'href') || '';

      if (!/^data:image\/(png|jpeg);base64,/i.test(href)) unsupported();
    }

    for (const { localName, value } of Array.from(node.attributes)) {
      if (/^on/i.test(localName)) unsupported();

      if (localName === 'href' && node.localName !== 'image' && !value.startsWith('#')) unsupported();

      const refs = localName === 'href' && value.startsWith('#') ? [value.slice(1)] : [];

      for (const match of value.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)) {
        if (!match[1].startsWith('#')) unsupported();

        refs.push(match[1].slice(1));
      }
      for (const id of refs) {
        if (copied.has(id) || svg.getElementById(id)) continue;

        const source = ids.get(id);

        if (!source) return unsupported();

        copied.add(id);

        const ref = source.cloneNode(true) as Element;

        defs.append(ref);
        inspect(ref, depth + 1);
      }
    }
    for (const child of Array.from(node.children)) inspect(child, depth + 1);
  }
  inspect(group, 0);

  const strength = read('printingStrength', 100) / 100;
  const ratios = ['cRatio', 'mRatio', 'yRatio', 'kRatio'].map((key) => (fullColor ? read(key, 100) / 100 : strength));

  ratios.push(strength);

  const xml = new TextEncoder().encode(new XMLSerializer().serializeToString(svg)).buffer;

  if (xml.byteLength > 12 * 1024 * 1024) return unsupported();

  return {
    printing: {
      channel,
      density: read('amDensity', 2, 0.01, 200),
      flags:
        (mode === 2 ? 1 : 0) |
        (options.reverseY ? 2 : 0) |
        (options.oneWayPrint === false ? 0 : 4) |
        (options.compensateInk === false ? 8 : 0),
      height,
      ink: read('ink', four ? 100 : 3, 0.01, 300),
      left: left / 10,
      module,
      passes,
      ratios,
      smooth: read('smooth', 1, 0.01, 10),
      top: top / 10,
      width,
    },
    repeat,
    speed: read('printingSpeed', 60, 0.01, 1000),
    travel: options.travel || 125,
    xml,
  };
}
