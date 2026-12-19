import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { type PresetName, presetNames } from '@core/app/constants/presetNames';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { getLayerGroupDisplayName } from '@core/app/svgedit/layer/layerNames';
import { includeBounds, isHidden } from '@core/app/svgedit/rotary/bounds';
import { previewGlyphs } from '@core/app/svgedit/text/outlineGlyphs';
import { buildWebFontFaceCssForNames } from '@core/helpers/image/webFontFaceCss';
import getRealSymbol from '@core/helpers/symbol-helper/getRealSymbol';

import { createOutlineReader, type SurfaceMark } from '../outlineReader';
import { hasPreviewPower, isPrintLayer } from '../previewLayer';

import { defaultTint, getFinish } from './materials';
import type { Matrix, Outline } from './types';

const dpmm = 10;
const textureLimit = 2048;
const ringLimit = 4096;
const reliefLimit = 1536;
const svgNS = 'http://www.w3.org/2000/svg';
const serializer = new XMLSerializer();

// A text guide can live in defs, a hidden group or a zero-power layer. Copy only
// geometry into the detached SVG, in the coordinate system used by textPath.
function copyTextGuides(text: SVGGraphicsElement, guides: Map<string, SVGPathElement>) {
  for (const label of text.querySelectorAll('textPath')) {
    const href = label.getAttribute('href') ?? label.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

    if (!href?.startsWith('#')) continue;

    let guide = guides.get(href);

    if (!guide) {
      const path = document.getElementById(href.slice(1));

      if (path?.localName !== 'path') continue;

      guide = document.createElementNS(svgNS, 'path');
      guide.id = 'preview-guide-' + guides.size;
      for (const attr of ['d', 'pathLength', 'transform']) {
        const value = path.getAttribute(attr);

        if (value !== null) guide.setAttribute(attr, value);
      }
      guides.set(href, guide);
    }

    label.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
    label.setAttribute('href', '#' + guide.id);
  }
}

function textureElement(
  source: SVGGraphicsElement,
  transform: DOMMatrix,
  color: string,
  filled: boolean,
  style: CSSStyleDeclaration,
  guides: Map<string, SVGPathElement>,
  reference?: string,
) {
  const copy = source.cloneNode(true) as SVGGraphicsElement;

  // Flatten the transform on a detached element. Do not consolidate live SVG transform lists.
  copy.setAttribute('transform', transform.toString());
  copy.removeAttribute('filter');
  copy.removeAttribute('vector-effect');
  copy.removeAttribute('style');
  copy.removeAttribute('class');
  for (const key of copy.getAttributeNames()) {
    if (key.startsWith('data-')) copy.removeAttribute(key);
  }

  if (reference) {
    copy.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
    copy.setAttribute('href', reference);
  }

  if (source.localName === 'text') {
    copyTextGuides(copy, guides);
    copy.style.fontFamily = style.fontFamily;
    copy.style.fontSize = style.fontSize;
    copy.style.fontStyle = style.fontStyle;
    copy.style.fontWeight = style.fontWeight;
    copy.style.letterSpacing = style.letterSpacing;
    copy.style.textAnchor = style.textAnchor;
  }

  if (source.localName !== 'image' && source.localName !== 'use') {
    copy.setAttribute('fill', filled ? color : 'none');
    copy.setAttribute('stroke', filled ? 'none' : color);

    if (!filled) copy.setAttribute('stroke-width', '2');
  }

  return serializer.serializeToString(copy);
}

// When a symbol mixes cut lines and engravings, keep only its non-cut leaves
// in the relief mask, with the placement and paint inherited from their groups.
function surfaceElement({ fill, matrix, node, stroke }: SurfaceMark) {
  const copy = node.cloneNode(true) as Element;

  copy.setAttribute('transform', matrix.toString());

  if (fill) copy.setAttribute('fill', fill);

  if (stroke) copy.setAttribute('stroke', stroke);

  return serializer.serializeToString(copy);
}

export async function snapshot(signal: AbortSignal, mode: 'flat' | 'ring' | 'rotary' = 'flat') {
  const rotary = mode !== 'flat';
  const root = document.querySelector<SVGSVGElement>('#svgcontent');
  const inverse = root?.getCTM()?.inverse();

  if (!root || !inverse) throw new Error('Missing canvas');

  const bounds = { height: -Infinity, width: -Infinity, x: Infinity, y: Infinity };
  const outlines: Outline[] = [];
  const art: Array<Blob | string> = [];
  const marks: Array<Blob | string> = [];
  const defs = new Map<string, string>();
  const guides = new Map<string, SVGPathElement>();
  const fonts = new Set<string>();
  const collectFont = (text: Element) => {
    const name = text.getAttribute('font-postscript');

    if (name) fonts.add(name);
  };
  let printing = false;
  let preset: PresetName | undefined;
  let presetName = '';
  let start = performance.now();
  let bytes = 0;

  const { readPlacement } = createOutlineReader(signal);
  const countBytes = (xml: string) => {
    bytes += xml.length;

    if (bytes > 64000000) throw new RangeError('Large artwork');

    return xml;
  };

  for (const layer of root.querySelectorAll(`g.layer${getCanvasLayerSelector()}:not([display="none"])`)) {
    // Print and Cut uses zero passes for the separate UV artwork. It supplies color only.
    const uvPrint = Number(layer.getAttribute('data-module')) === LayerModule.UV_PRINT;

    if (layer.getAttribute('data-repeat') === '0' && (rotary || !uvPrint)) continue;

    if (layer.hasAttribute('data-pnc-hidden')) continue;

    if (!hasPreviewPower(layer) || (rotary && layer.matches('[data-ref="1"],[data-ref="true"]'))) continue;

    const config = presetNames[layer.getAttribute('data-configName') ?? ''];
    const print = isPrintLayer(layer);
    const scoreLayer = layer.getAttribute('data-template-score') === '1';
    const cutLayer = !rotary && !scoreLayer && !print && config?.preset !== 'engraving';
    const name = getLayerGroupDisplayName(layer, layer.getAttribute('data-canvas-id') || 'c0');
    const color = layer.getAttribute('data-color') || '#333333';
    const elements = layer.querySelectorAll<SVGGraphicsElement>(`${dashShapes},image,text,use`);

    for (const item of elements) {
      if (performance.now() - start >= 6) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));

        if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

        start = performance.now();
      }

      if (isHidden(item)) continue;

      const matrix = item.getCTM();

      if (!matrix) continue;

      // Chromium returns legacy SVGMatrix objects for getCTM, even with modern DOMMatrix types.
      const transform = DOMMatrix.fromMatrix(inverse.multiply(matrix));
      const style = getComputedStyle(item);
      const filled =
        style.fill !== 'none' && Number.parseFloat(style.fillOpacity) !== 0 && !/^rgba\(.+, 0\)$/.test(style.fill);

      const isText = item.localName === 'text';
      const vector = isText || item.matches(dashShapes);

      if (vector && !filled && (style.stroke === 'none' || Number(style.strokeOpacity) === 0)) {
        continue;
      }

      const href = item.getAttribute('href') ?? item.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

      if (item.localName === 'image' && !href?.startsWith('data:image/')) continue;

      const addOutline = ({ d, matrix }: Outline) => {
        const mm = matrix.map((value) => value / dpmm) as Matrix;

        outlines.push({ d, layer: name, matrix: mm, sourceId: item.id || undefined });
      };
      let reference: string | undefined;
      let surface: SurfaceMark[] | undefined;

      if (item.localName === 'use') {
        const ref = getRealSymbol(item);

        if (!ref) continue;

        reference = '#' + ref.id;

        if (!defs.has(reference)) {
          if (ref.localName === 'text') collectFont(ref);

          ref.querySelectorAll('text').forEach(collectFont);

          defs.set(reference, countBytes(serializer.serializeToString(ref)));
        }

        // A cached SVG image is only a canvas optimization. Resolve its source for
        // both the surface and the mesh, without changing the editor's reference.
        if (cutLayer && !item.matches('[data-bitmap="1"]')) {
          const placement = await readPlacement(item, ref, transform, style);

          if (placement.outlines.length) {
            placement.outlines.forEach(addOutline);
            surface = placement.marks;
          }
        }
      }

      if (!preset || (config?.thicknessMm && !preset.thicknessMm)) {
        preset = config;
        presetName = layer.getAttribute('data-configName') ?? '';
      }

      const cutCandidate = cutLayer && vector && !filled && style.strokeDasharray === 'none';
      let path = '';
      let textureSource = item;

      if (cutCandidate && isText) {
        try {
          path = await previewGlyphs(item, signal);
        } catch {
          // Missing fonts and unsupported layouts still get the original text texture.
        }

        if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

        if (path) {
          textureSource = document.createElementNS(svgNS, 'path');
          textureSource.setAttribute('d', path);
        }
      } else if (cutCandidate && !isText) {
        path = shapePath(item);
      }

      if (path) {
        const { a, b, c, d, e, f } = transform;

        addOutline({ d: path, matrix: [a, b, c, d, e, f] });
      }

      if (textureSource.localName === 'text') collectFont(textureSource);

      includeBounds(item, transform, bounds);

      if (art.length >= 15000) throw new RangeError('Large artwork');

      const xml = countBytes(textureElement(textureSource, transform, color, filled, style, guides, reference));

      // Share large embedded data URLs between the two SVG blobs rather than encoding them twice.
      const part = xml.length > 65536 ? new Blob([xml]) : xml;

      art.push(part);

      if (print) {
        printing = true;
      } else if (surface) {
        for (const mark of surface) marks.push(countBytes(surfaceElement(mark)));
      } else if (!/[zZ]/.test(path)) {
        // Open scores stay visible on polished stock. Closed glyphs only cut.
        marks.push(part);
      }
    }
  }

  const { height, width, x, y } = bounds;

  if (!Number.isFinite(x + y + height + width)) throw new Error('Missing artwork');

  // Both images decode outside the editor document. Share the embedded faces across passes.
  const fontStyle = new Blob([await buildWebFontFaceCssForNames(fonts, signal)]);

  if (bytes + fontStyle.size > 64000000) throw new RangeError('Large artwork');

  const w = Math.max(4, width - x);
  const h = Math.max(4, height - y);
  const left = (x + width - w) / 2;
  const top = (y + height - h) / 2;
  const guideDefs = Array.from(guides.values(), (guide) => serializer.serializeToString(guide));
  // Reserve a transparent border for strokes centred on the outermost path.
  const padding = rotary ? 2 : 0;
  const tw = w + padding * 2;
  const th = h + padding * 2;
  // A band several millimetres wide can fill the viewport. Rasterize the ink and
  // height field on the same grid so the polished edge follows the actual glyph.
  // Cap the long side and the worker pixel count independently for wrapped art.
  const ringScale = Math.min(128 / dpmm, ringLimit / Math.max(tw, th), Math.sqrt(reliefLimit ** 2 / (tw * th)));
  const makeTexture = (items: Array<Blob | string>, mask = false) => {
    // On larger stock a lower-resolution height field gives a soft bevel.
    const scale =
      mode === 'ring' ? ringScale : Math.min(mask ? 0.8 : 4, (mask ? reliefLimit : textureLimit) / Math.max(tw, th));
    const pixels = (size: number) => Math.min(ringLimit, Math.ceil(size * scale));
    const markup = [
      `<svg xmlns="${svgNS}" viewBox="${left - padding} ${top - padding} ${tw} ${th}" width="${pixels(tw)}" height="${pixels(th)}" preserveAspectRatio="none"><defs>`,
      ...defs.values(),
      ...guideDefs,
      '</defs>',
      fontStyle,
      // Layer colors identify operations. Only bitmap pixels should encode grayscale depth.
      ...(mask
        ? ['<style>[fill]:not([fill="none"]){fill:black} [stroke]:not([stroke="none"]){stroke:black}</style>']
        : []),
      ...items,
      '</svg>',
    ];

    return new Blob(markup, { type: 'image/svg+xml' });
  };

  return {
    artwork: { height: h / dpmm, width: w / dpmm, x: left / dpmm, y: top / dpmm },
    engraving: marks.length ? makeTexture(marks, true) : undefined,
    material: getFinish(preset?.material),
    outlines,
    printing,
    texture: makeTexture(art),
    textureBox: { height: th / dpmm, width: tw / dpmm, x: (left - padding) / dpmm, y: (top - padding) / dpmm },
    thickness: preset?.thicknessMm ?? 3,
    tint: defaultTint(presetName),
  };
}

export async function decodeArtwork(blob: Blob, signal: AbortSignal) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  const cancel = () => image.removeAttribute('src');

  signal.addEventListener('abort', cancel, { once: true });
  try {
    image.src = url;
    await image.decode();
    signal.throwIfAborted();

    return image;
  } finally {
    signal.removeEventListener('abort', cancel);
    URL.revokeObjectURL(url);
  }
}
