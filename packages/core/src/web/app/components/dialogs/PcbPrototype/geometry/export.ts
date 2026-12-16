import type { Bounds, Polygon } from '../types';

import { svgPath } from './index';

function mm(value: number): number {
  const rounded = Math.round(value * 1e6);

  if (!Number.isSafeInteger(rounded)) throw new Error('Invalid SVG coordinate.');

  return rounded / 1e6;
}

function xmlText(value: string): string {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

// Use the same physical frame for every pass, even if a region covers only part of the board.
export function renderSvg(polygons: Polygon[], bounds: Bounds, label: string): string {
  const width = mm(bounds.width);
  const height = mm(bounds.height);
  const left = mm(bounds.x);
  const top = mm(bounds.y + bounds.height);

  if (width <= 0 || height <= 0) throw new Error('Invalid SVG dimensions.');

  const paths = polygons.map((polygon) => {
    if (polygon.length < 3) throw new Error('Incomplete SVG contour.');

    return polygon.map(({ x, y }) => ({ x: mm(x - left), y: mm(top - y) }));
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">`,
    `  <title>${xmlText(label)}</title>`,
    `  <path d="${svgPath(paths)}" fill="#000000" fill-rule="evenodd" stroke="none"/>`,
    '</svg>',
  ].join('\n');
}
