import type { Font } from 'fontkit';

import NS from '@core/app/constants/namespaces';
import { parseViewBox } from '@core/app/svgedit/operations/import/vectorImport/svgViewport';
import { applyBundledFontStyle, getBundledFonts } from '@core/helpers/fonts/bundledFonts';

import { prepareEditableText } from './editableText';
import { layoutRuns } from './layoutRuns';
import { loadLocalGlyphs } from './loadLocalGlyphs';

export type ResolveFont = (family: string, weight: number, italic: boolean) => Promise<Font | undefined>;

export interface PlacedGlyph {
  advance: number;
  draw: (x: number, y: number, angle: number, dx: number, dy: number) => string;
}

function fontGlyphs(font: Font, value: string, size: number): PlacedGlyph[] {
  const scale = size / font.unitsPerEm;
  const { direction, glyphs, positions } = font.layout(value);

  if (direction !== 'ltr' || !glyphs.length || glyphs.some((glyph) => !glyph.id)) throw new Error('text-glyph');

  return glyphs.map((glyph, index) => {
    const position = positions[index];

    return {
      advance: position.xAdvance * scale,
      draw(x, y, angle, dx, dy) {
        let shape = glyph.path.translate(position.xOffset, position.yOffset).scale(scale, -scale);

        if (angle || dx || dy) shape = shape.translate(dx, dy).rotate(angle);

        const d = shape.translate(x, y).toSVG();

        // A font can map a character to a nonzero glyph that has no vector outline.
        if (!d.trim() && glyph.codePoints.some((point) => !/\s/u.test(String.fromCodePoint(point)))) {
          throw new Error('text-glyph');
        }

        return d;
      },
    };
  });
}

const inherited = (element: Element, name: string, fallback: string) => {
  for (let node: Element | null = element; node; node = node.parentElement) {
    const value = node.getAttribute(name)?.trim();

    if (value && value !== 'inherit') return value;
  }

  return fallback;
};

const length = (raw: null | string, base?: number, em?: number) => {
  if (!raw) return 0;

  const match = raw.trim().match(/^([-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?)(pt|px|mm|cm|in|em|%)?$/i);

  if (!match) throw new Error('text-length');

  const factor: Record<string, number> = {
    '%': (base ?? Number.NaN) / 100,
    cm: 72 / 2.54,
    em: em ?? Number.NaN,
    in: 72,
    mm: 72 / 25.4,
    pt: 1,
    px: 1,
  };
  const value = Number(match[1]) * factor[match[2]?.toLowerCase() ?? 'px'];

  if (!Number.isFinite(value) || Math.abs(value) > 1e6) throw new Error('text-length');

  return value;
};

function textPath(element: Element) {
  const id = element.getAttribute('href') ?? element.getAttributeNS(NS.XLINK, 'href');
  const path = id?.startsWith('#') ? element.ownerDocument.getElementById(id.slice(1)) : null;

  if (path?.localName !== 'path' || path.hasAttribute('pathLength') || path.hasAttribute('transform')) {
    throw new Error('text-reference');
  }

  const curve = path as unknown as SVGPathElement;
  const total = curve.getTotalLength();

  if (!(total > 0)) throw new Error('text-reference');

  return { curve, offset: length(element.getAttribute('startOffset'), total), total };
}

// Work on a detached copy. Only convert when every glyph and its placement can be represented.
// Unknown scripts, layout directives or missing glyphs must leave the original for FluxSVG.
export async function outlineText(doc: Document, resolve: ResolveFont, editable = false) {
  let local: Awaited<ReturnType<typeof loadLocalGlyphs>> | undefined;

  try {
    await replaceText(doc, resolve, async () => (local ??= await loadLocalGlyphs()), editable);

    return Boolean(local);
  } finally {
    local?.dispose();
  }
}

// The editor's font picker intentionally omits packaged faces. Resolve them
// before layout so the browser and the existing Fontkit task cache use the
// same local data, including when the web registry has a remote duplicate.
async function prepareBundledFonts(doc: Document, resolve: ResolveFont) {
  const families = new Set<string>();

  for (const node of doc.querySelectorAll('[font-family]')) {
    families.add(
      node
        .getAttribute('font-family')!
        .split(',')[0]
        .trim()
        .replace(/^['"]|['"]$/g, '')
        .toLowerCase(),
    );
  }

  if (!families.size) return;

  for (const face of getBundledFonts()) {
    if (!families.has(face.family.toLowerCase()) || !face.postscriptName) continue;

    try {
      applyBundledFontStyle(face.postscriptName);
      await Promise.all([
        resolve(face.family, face.weight ?? 400, Boolean(face.italic)),
        document.fonts?.load?.((face.weight ?? 400) + ' 16px "' + face.family + '"'),
      ]);
    } catch {
      // A missing font file must not discard an editable label.
      continue;
    }
  }
}

async function replaceText(doc: Document, resolve: ResolveFont, getLocal: typeof loadLocalGlyphs, editable: boolean) {
  if (editable) await prepareBundledFonts(doc, resolve);

  let budget = 4096;
  let outlineBudget = 12 * 1024 * 1024;
  let deadline = performance.now() + 6;
  const fonts = new Map<string, Font | undefined>();

  const decoration =
    '[text-decoration]:not([text-decoration="none"]),[text-decoration-line]:not([text-decoration-line="none"])';

  for (const text of doc.querySelectorAll('text')) {
    const native =
      editable &&
      !text.closest(
        'svg svg:not([overflow="visible"]), symbol:not([overflow="visible"]),g[opacity]:not([opacity="1"])',
      );

    if (native && prepareEditableText(text)) continue;

    if (native && (text.textContent?.length ?? 0) <= budget && layoutRuns(text)) {
      budget -= text.textContent?.length ?? 0;
      continue;
    }

    // Decorations propagate through descendants even when a child explicitly says "none".
    if (text.closest(decoration) || text.querySelector(decoration)) throw new Error('text-decoration');

    // The browser default is locale dependent. Let it resolve an omitted family.
    const families = inherited(text, 'font-family', '');

    if (families.length > 1024 || /[(){};]/.test(families)) throw new Error('text-font');

    const family = families
      .split(',')[0]
      .trim()
      .replace(/^["']|["']$/g, '');
    const weight = inherited(text, 'font-weight', 'normal');
    const numericWeight = weight === 'bold' ? 700 : weight === 'normal' ? 400 : Number(weight);
    const style = inherited(text, 'font-style', 'normal');
    const size = length(inherited(text, 'font-size', '12'));
    const anchor = inherited(text, 'text-anchor', 'start');
    const spacing = inherited(text, 'letter-spacing', 'normal');
    const tracking = spacing === 'normal' ? 0 : length(spacing);
    const space = inherited(text, 'xml:space', 'default');

    if (
      !Number.isFinite(numericWeight) ||
      numericWeight < 1 ||
      numericWeight > 1000 ||
      !['italic', 'normal'].includes(style) ||
      !['end', 'middle', 'start'].includes(anchor) ||
      inherited(text, 'font-variant', 'normal') !== 'normal' ||
      text.closest('[baseline-shift]:not([baseline-shift="baseline"]):not([baseline-shift="0"])') ||
      inherited(text, 'direction', 'ltr') !== 'ltr' ||
      inherited(text, 'writing-mode', 'horizontal-tb') !== 'horizontal-tb' ||
      inherited(text, 'word-spacing', 'normal') !== 'normal' ||
      inherited(text, 'dominant-baseline', 'auto') !== 'auto' ||
      !['default', 'preserve'].includes(space) ||
      inherited(text, 'alignment-baseline', 'auto') !== 'auto' ||
      text.matches('[rotate],[textLength],[lengthAdjust]') ||
      size <= 0 ||
      text.textContent!.length > budget
    ) {
      throw new Error('text-layout');
    }

    budget -= text.textContent!.length;

    const fontKey = JSON.stringify([family, numericWeight, style]);

    if (family && !fonts.has(fontKey)) {
      fonts.set(fontKey, await resolve(family, numericWeight, style === 'italic'));
    }

    const font = fonts.get(fontKey);

    if (!font && typeof OffscreenCanvas === 'undefined') throw new Error('text-font');

    const outlines: SVGPathElement[] = [];
    // Resolve percentages only for a known SVG viewport. A symbol's size
    // depends on its eventual use instance and cannot be guessed here.
    const viewport = text.closest('svg, symbol');
    const box = viewport?.localName === 'svg' && parseViewBox(viewport.getAttribute('viewBox'));
    const position = (node: Element, key: 'dx' | 'dy' | 'x' | 'y') =>
      length(node.getAttribute(key), box ? box[key.endsWith('x') ? 2 : 3] : undefined, size);
    let x = position(text, 'x') + position(text, 'dx');
    let y = position(text, 'y') + position(text, 'dy');
    const children = Array.from(text.childNodes).filter((c) => c.nodeType !== 8 && c.textContent?.length);

    if (children.length > 1 && anchor !== 'start') throw new Error('text-anchor');

    let previousSpace = true;

    for (const [index, child] of children.entries()) {
      const d: string[] = [];
      const node = child.nodeType === 1 ? (child as Element) : undefined;

      if (
        node &&
        (node.childElementCount ||
          !['textPath', 'tspan'].includes(node.localName) ||
          Array.from(node.attributes).some(
            (attr) =>
              ![
                'dx',
                'dy',
                'fill',
                'fill-opacity',
                'href',
                'startOffset',
                'stroke',
                'stroke-opacity',
                'stroke-width',
                'x',
                'y',
              ].includes(attr.localName),
          ))
      ) {
        throw new Error('text-span');
      }

      if (node?.hasAttribute('x')) x = position(node, 'x');

      if (node?.hasAttribute('y')) y = position(node, 'y');

      if (node) {
        x += position(node, 'dx');
        y += position(node, 'dy');
      }

      const path = node?.localName === 'textPath' ? textPath(node) : undefined;

      if (path && children.length !== 1) throw new Error('text-path-spans');

      if (path) x += path.offset;

      let value = child.textContent!.replace(/[\n\r\t]/g, ' ');

      if (space !== 'preserve') {
        value = value.replace(/ +/g, ' ');

        if (previousSpace) value = value.replace(/^ /, '');

        if (index === children.length - 1) value = value.replace(/ $/, '');
      }

      if (!value) continue;

      previousSpace = value.endsWith(' ');

      const glyphs = font
        ? fontGlyphs(font, value, size)
        : await (await getLocal()).render(families, numericWeight, style === 'italic', size, value);
      const width = glyphs.reduce((sum, p) => sum + p.advance + tracking, 0) - tracking;

      if (anchor === 'end') x -= width;
      else if (anchor === 'middle') x -= width / 2;

      for (const { advance, draw } of glyphs) {
        if (performance.now() > deadline) {
          await new Promise((resume) => setTimeout(resume, 0));
          deadline = performance.now() + 6;
        }

        let segment: string;

        if (path) {
          const center = x + advance / 2;

          if (center < 0 || center > path.total) throw new Error('text-path-overflow');

          const middle = path.curve.getPointAtLength(center);
          const from = path.curve.getPointAtLength(Math.max(0, center - 0.01));
          const to = path.curve.getPointAtLength(Math.min(path.total, center + 0.01));

          segment = draw(middle.x, middle.y, Math.atan2(to.y - from.y, to.x - from.x), -advance / 2, y);
        } else {
          segment = draw(x, y, 0, 0, 0);
        }

        outlineBudget -= segment.length;

        if (outlineBudget < 0) throw new Error('text-limit');

        d.push(segment);
        x += advance + tracking;
      }

      const part = doc.createElementNS(NS.SVG, 'path');
      const outline = d.join(' ').trim();

      if (!outline && !value.trim()) continue;

      if (!outline || /NaN|Infinity/.test(outline)) throw new Error('text-outline');

      part.setAttribute('d', outline);

      // Potrace emits compound paths with even-odd counters, including inside CJK strokes.
      if (!font) part.setAttribute('fill-rule', 'evenodd');

      for (const key of ['fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'stroke-width']) {
        if (node?.hasAttribute(key)) part.setAttribute(key, node.getAttribute(key)!);
      }
      outlines.push(part);
    }

    if (outlines.length === 0 || (outlines.length > 1 && text.id)) throw new Error('text-empty-or-group');

    const replacement = outlines.length === 1 ? outlines[0] : doc.createElementNS(NS.SVG, 'g');

    if (outlines.length > 1) replacement.append(...outlines);

    for (const attr of Array.from(text.attributes)) {
      if (!['d', 'dx', 'dy', 'x', 'y'].includes(attr.localName) && !replacement.hasAttribute(attr.name)) {
        replacement.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
      }
    }
    text.replaceWith(replacement);
  }
}
