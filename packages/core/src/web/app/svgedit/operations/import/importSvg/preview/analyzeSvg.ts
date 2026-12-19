import { SVGPathData } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';
import { normalizeStaticStyles } from '@core/helpers/svg-preprocessing/staticStyles';
import { flattenStyles } from '@core/helpers/svg-preprocessing/styles';

import { stripActivity } from '../../vectorImport/staticArtwork';

interface SvgAnalysis {
  colors?: number;
  grouped?: string;
  hasFill?: boolean;
  layers?: number;
  outline?: string;
  source: string;
  swatches?: string[];
}

const shapes = new Set(['circle', 'ellipse', 'line', 'path', 'polygon', 'polyline', 'rect']);
const defaults = {
  color: 'black',
  fill: 'black',
  'fill-opacity': '1',
  stroke: 'none',
  'stroke-linecap': 'butt',
  'stroke-opacity': '1',
  'stroke-width': '1',
  visibility: 'visible',
};
const inherited = Object.keys(defaults) as Array<keyof typeof defaults>;

function namedGroup(node: Element) {
  return (
    node.id.trim() ||
    (node.getAttributeNS(NS.INKSCAPE, 'groupmode') === 'layer' && node.getAttributeNS(NS.INKSCAPE, 'label')?.trim()) ||
    (node.getAttribute('class') === 'layer' &&
      Array.from(node.children)
        .find((child) => child.localName === 'title')
        ?.textContent?.trim())
  );
}

// The only consumer of this XML is an isolated <img>. Never mount the drawing or its CSS in the editor.
function staticCopy(input: Document) {
  const doc = input.cloneNode(true) as Document;

  stripActivity(doc);
  for (const node of doc.querySelectorAll('foreignObject')) node.remove();
  for (const node of doc.querySelectorAll('[*|href]')) {
    for (const attr of Array.from(node.attributes)) {
      if (attr.localName !== 'href' || attr.value.trim().startsWith('#')) continue;

      if (node.localName === 'image' && /^data:image\/(png|jpeg|jpg|webp|bmp);base64,/i.test(attr.value)) continue;

      node.removeAttributeNode(attr);
    }
  }

  return doc;
}

const positive = (value: string) => Number.parseFloat(value) > 0;

// Match the divider's inherited presentation attributes after the importer's detached CSS cascade.
function estimate(doc: Document, printing: boolean, result: SvgAnalysis, serialize: () => string) {
  const layers = new Set<number>();
  const colors = new Set<string>();
  const unpainted = new Set<Element>();
  const paths = new Map<Element, 'empty' | 'line' | 'shape'>();
  let pathCharacters = 0;
  const vectors = new Map<Element, { fill: boolean; stroke: boolean }>();
  const context = document.createElement('canvas').getContext('2d');
  let knownColors = Boolean(context);
  let mixed = false;
  let nextLayer = 0;
  let visits = 0;

  // Match the divider for moves, line-only subpaths and incomplete commands.
  // Bound parsing separately from the use-visit budget, reusing each classification.
  function classifyPath(node: Element) {
    const cached = paths.get(node);

    if (cached) return cached;

    // A points list has the same implicit line segments as a path's first move.
    const d = node.localName === 'path' ? (node.getAttribute('d') ?? '') : 'M' + node.getAttribute('points');

    pathCharacters += d.length;

    if (pathCharacters > 2_000_000 || d.length > 65_536) throw new Error('SVG preview complexity');

    let line = false;
    let kind: 'empty' | 'line' | 'shape' = 'empty';

    for (const command of SVGPathData.parse(d)) {
      if (command.type === SVGPathData.MOVE_TO) {
        line = false;
      } else if (command.type !== SVGPathData.CLOSE_PATH) {
        if (line || !(command.type & SVGPathData.LINE_COMMANDS)) {
          kind = 'shape';
          break;
        }

        line = true;
        kind = 'line';
      }
    }

    paths.set(node, kind);

    return kind;
  }

  function color(value: string) {
    if (!value || !context || !knownColors) return;

    // Canvas normalizes equivalent named, hex and rgb paints. Invalid paints leave the sentinel unchanged.
    context.fillStyle = 'transparent';
    context.fillStyle = value;

    if (!context.fillStyle.startsWith('#')) knownColors = false;
    else colors.add(context.fillStyle);
  }

  function visit(node: Element, parent: typeof defaults, layer: number, depth: number, instance = false) {
    // Bound repeated <use> expansion independently of the number of elements in the file.
    if (depth > 64 || ++visits > 60_000) throw new Error('SVG preview complexity');

    if (node.namespaceURI !== NS.SVG || node.getAttribute('display') === 'none') return;

    if (Number.parseFloat(node.getAttribute('opacity') ?? '1') <= 0) return;

    const tag = node.localName;
    const style = { ...parent };

    for (const key of inherited) {
      const value = node.getAttribute(key)?.trim().toLowerCase();

      if (value && value !== 'inherit') style[key] = value;
    }

    // Markers can be rasterized and filters can suppress entire shapes.
    if (
      ['marker', 'marker-start', 'marker-mid', 'marker-end', 'filter'].some((key) => {
        const value = node.getAttribute(key);

        return value && value !== 'none';
      })
    ) {
      mixed = true;
    }

    if (tag === 'use') {
      const target = resolveLocalHref(node, doc);

      if (target) visit(target, style, layer, depth + 1, true);

      return;
    }

    if (tag === 'svg' || tag === 'g' || tag === 'a' || (instance && tag === 'symbol')) {
      // A nested SVG clips to its viewport by default. Counting the clipped
      // artwork would require layout, which the detached preview avoids.
      if (tag === 'svg' && depth > 0 && node.getAttribute('overflow') !== 'visible') mixed = true;

      // Only the outermost named group creates a part. Repeated labels get distinct suffixes.
      const part = !layer && tag === 'g' && namedGroup(node) ? ++nextLayer : layer;

      for (const child of node.children) visit(child, style, part, depth + 1);

      return;
    }

    if (style.visibility === 'hidden' || style.visibility === 'collapse') {
      // A visible child can restore part of the label during run layout.
      if (tag === 'text' && node.querySelector('[visibility="visible"]')) mixed = true;

      return;
    }

    if (tag === 'image') mixed = true;

    const text = tag === 'text';

    if (text ? !node.textContent?.trim() : !shapes.has(tag)) return;

    // Empty geometry must not introduce a phantom group or color.
    if (
      tag === 'rect' &&
      (!positive(node.getAttribute('width') ?? '') || !positive(node.getAttribute('height') ?? ''))
    ) {
      return;
    }

    if (tag === 'circle' && !positive(node.getAttribute('r') ?? '')) return;

    if (tag === 'ellipse') {
      const rx = node.getAttribute('rx') ?? 'auto';
      const ry = node.getAttribute('ry') ?? 'auto';

      if (!positive(rx === 'auto' ? ry : rx) || !positive(ry === 'auto' ? rx : ry)) return;
    }

    if (
      tag === 'line' &&
      style['stroke-linecap'] === 'butt' &&
      (node.getAttribute('x1') ?? '0') === (node.getAttribute('x2') ?? '0') &&
      (node.getAttribute('y1') ?? '0') === (node.getAttribute('y2') ?? '0')
    ) {
      return;
    }

    const points = tag === 'polygon' || tag === 'polyline';

    if (points && !node.getAttribute('points')?.trim()) return;

    const path = (tag === 'path' || points) && classifyPath(node);

    if (path === 'empty') return;

    const paint = (value: string) => {
      const resolved = value === 'currentcolor' ? style.color : value;

      return resolved === 'none' || resolved === 'transparent' ? '' : resolved;
    };
    let fill = positive(style['fill-opacity']) ? paint(style.fill) : '';
    const stroke = positive(style['stroke-opacity']) && positive(style['stroke-width']) ? paint(style.stroke) : '';

    // The divider suppresses literal hex white on shapes, before normalizing other color spellings.
    if (tag === 'line' || (path === 'line' && !stroke) || (!text && /^#f{3}(?:f{3})?$/.test(fill))) fill = '';

    // Runs can restore paint even on a transparent parent. Check before
    // dropping an unpainted label, without measuring individual glyphs.
    if (text && node.querySelector('[fill], [stroke], [fill-opacity], [stroke-opacity], [stroke-width]')) {
      knownColors = false;

      if (!fill && !stroke) mixed = true;
    }

    if (!fill && !stroke) {
      if (!text) unpainted.add(node);

      return;
    }

    layers.add(layer);
    color(stroke);

    if (text) {
      // Editable labels keep their fill and are assigned once, by stroke when present.
      if (!stroke) color(fill);

      return;
    }

    color(fill);

    const previous = vectors.get(node);

    vectors.set(node, { fill: Boolean(fill || previous?.fill), stroke: Boolean(stroke || previous?.stroke) });
  }

  visit(doc.documentElement, defaults, 0, 0);

  if (!mixed && layers.size) result.layers = layers.size;

  if (!printing && !mixed && knownColors && colors.size) {
    result.colors = colors.size;

    if (colors.size <= 6) result.swatches = [...colors];
  }

  if (printing || !vectors.size) return;

  result.hasFill = Array.from(vectors.values()).some(({ fill }) => fill);

  // Repainting a shared definition would reveal invisible instances. In
  // this case retain the original preview with the computed layer hints.
  if (Array.from(unpainted).some((node) => vectors.has(node))) return;

  if (result.layers === 1 && layers.has(0) && !doc.querySelector('use, text')) {
    for (const [node, { fill, stroke }] of vectors) {
      node.setAttribute('fill', fill ? 'black' : 'none');
      node.setAttribute('stroke', stroke ? 'black' : 'none');
    }
    result.grouped = serialize();
  }

  // Keep the original viewport, transforms and clip definitions. Non-scaling hairlines stay
  // readable even when the source coordinates span many thousands of units.
  for (const node of vectors.keys()) {
    node.setAttribute('fill', 'none');
    node.setAttribute('stroke', 'black');
    node.setAttribute('stroke-width', '1.25');
    node.setAttribute('stroke-opacity', '1');
    node.setAttribute('vector-effect', 'non-scaling-stroke');
  }
  result.outline = serialize();
}

export async function analyzeSvg(input: Document, printing: boolean): Promise<SvgAnalysis> {
  const doc = staticCopy(input);
  const serialize = () => new XMLSerializer().serializeToString(doc.documentElement);
  const result: SvgAnalysis = { source: serialize() };

  try {
    await flattenStyles(doc);
    normalizeStaticStyles(doc);
    estimate(doc, printing, result, serialize);
  } catch {
    // Unsupported CSS or an oversized reference tree can still be shown as original artwork.
  }

  return result;
}
