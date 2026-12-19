import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';

const geometry = new Set(['circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect']);
const black = /^(?:black|#000(?:000)?|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)|none|transparent)$/i;
const fragment = (raw: string) => raw.match(/^url\(\s*['"]?#([^\s"')]+)['"]?\s*\)$/)?.[1];

// An all-black luminance mask has zero coverage. Alpha masks can be fully
// opaque with the same paint, so leave them and unsupported content alone.
function emptyMask(mask: Element) {
  if ((mask.getAttribute('mask-type') ?? 'luminance') !== 'luminance') return false;

  for (const node of [mask, ...mask.querySelectorAll('*')]) {
    if (node.hasAttribute('filter') || node.matches('[marker],[marker-end],[marker-start],[marker-mid]')) return false;

    if (node === mask || ['desc', 'g', 'title'].includes(node.localName)) continue;

    if (!geometry.has(node.localName)) return false;

    const fill = node.closest('[fill]')?.getAttribute('fill') ?? 'black';
    const stroke = node.closest('[stroke]')?.getAttribute('stroke') ?? 'none';

    if (!black.test(fill) || !black.test(stroke)) return false;
  }

  return true;
}

function bounds(node: Element) {
  const value = (key: string) => Number(node.getAttribute(key));

  if (node.localName === 'rect') {
    return { height: value('height'), width: value('width'), x: value('x'), y: value('y') };
  }

  if (node.localName === 'circle' || node.localName === 'ellipse') {
    const rx = value(node.localName === 'circle' ? 'r' : 'rx');
    const ry = value(node.localName === 'circle' ? 'r' : 'ry');

    return { height: 2 * ry, width: 2 * rx, x: value('cx') - rx, y: value('cy') - ry };
  }

  const d = node.getAttribute('d');

  if (node.localName !== 'path' || !d || d.length > 65_536) return;

  try {
    const { maxX, maxY, minX, minY } = new SVGPathData(d).getBounds();

    return { height: maxY - minY, width: maxX - minX, x: minX, y: minY };
  } catch {
    // The divider handles incomplete contour prefixes.
    return;
  }
}

// The divider implements a simple feOffset as a vector translation. Its
// filter region remains in the original coordinates and still clips the result.
function offsetClip(node: Element, filter: Element) {
  const offset = filter.firstElementChild;

  if (
    filter.childElementCount !== 1 ||
    offset?.localName !== 'feOffset' ||
    (offset.getAttribute('in') ?? 'SourceGraphic') !== 'SourceGraphic' ||
    (filter.getAttribute('primitiveUnits') ?? 'userSpaceOnUse') !== 'userSpaceOnUse' ||
    (filter.getAttribute('filterUnits') ?? 'objectBoundingBox') !== 'objectBoundingBox' ||
    node.matches('[clip-path],[mask]') ||
    node.closest('[stroke]:not([stroke="none"]),[marker],[marker-start],[marker-mid],[marker-end]')
  ) {
    return;
  }

  const box = bounds(node);

  if (!box || !(box.width > 0 && box.height > 0)) return;

  const fraction = (key: string, fallback: number) => {
    const raw = filter.getAttribute(key)?.trim();

    if (!raw) return fallback;

    return raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
  };
  const x = fraction('x', -0.1) * box.width - Number(offset.getAttribute('dx'));
  const y = fraction('y', -0.1) * box.height - Number(offset.getAttribute('dy'));
  const width = fraction('width', 1.2) * box.width;
  const height = fraction('height', 1.2) * box.height;

  if (![x, y, width, height, box.x, box.y].every(Number.isFinite) || width < 0 || height < 0) return;

  if (x >= box.width || y >= box.height || x + width <= 0 || y + height <= 0 || !width || !height) {
    node.setAttribute('display', 'none');
    node.removeAttribute('filter');

    return;
  }

  if (x <= 0 && y <= 0 && x + width >= box.width && y + height >= box.height) return;

  return { height, width, x: x + box.x, y: y + box.y };
}

export function normalizeStaticEffects(doc: Document) {
  const masks = new Set<Element>(Array.from(doc.querySelectorAll('mask')).filter(emptyMask));

  for (const node of doc.querySelectorAll('[mask]')) {
    const id = fragment(node.getAttribute('mask')!);
    const mask = id && doc.getElementById(id);

    if (mask && masks.has(mask)) {
      node.removeAttribute('mask');
      node.removeAttribute('filter');
      node.setAttribute('display', 'none');
    }
  }

  let sequence = 0;
  const defs = doc.createElementNS(NS.SVG, 'defs');

  for (const node of doc.querySelectorAll('[filter]')) {
    const id = fragment(node.getAttribute('filter')!);
    const filter = id && doc.getElementById(id);

    if (!filter || filter.localName !== 'filter') continue;

    const box = offsetClip(node, filter);

    if (!box) continue;

    const clip = doc.createElementNS(NS.SVG, 'clipPath');
    const rect = doc.createElementNS(NS.SVG, 'rect');

    do {
      clip.id = 'beam-filter-clip-' + ++sequence;
    } while (doc.getElementById(clip.id));

    for (const [key, value] of Object.entries(box)) rect.setAttribute(key, String(value));

    clip.appendChild(rect);
    defs.appendChild(clip);
    node.setAttribute('clip-path', 'url(#' + clip.id + ')');
  }

  if (defs.childElementCount) doc.documentElement.appendChild(defs);
}
