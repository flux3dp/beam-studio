import NS from '@core/app/constants/namespaces';
import { parseViewBox } from '@core/app/svgedit/operations/import/vectorImport/svgViewport';

import { importViewport } from './importViewport';

// Browser metrics are needed for relative shifts, anchors, bidi and per-glyph
// positioning. Rebuild only inert text attributes. No user DOM, style sheet,
// URLs, markup or event handlers enter the measurement tree.
const typography = [
  'font-family',
  'font-weight',
  'font-size',
  'font-style',
  'font-variant',
  'letter-spacing',
  'word-spacing',
  'writing-mode',
  'direction',
  'dominant-baseline',
  'alignment-baseline',
  'baseline-shift',
  'text-anchor',
  'unicode-bidi',
];
const positions = ['x', 'y', 'dx', 'dy', 'rotate'];
const paints = ['color', 'fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'stroke-width', 'visibility'];
const reference = (node: Element) => node.getAttribute('href') ?? node.getAttributeNS(NS.XLINK, 'href');

function copy(source: Element, target: Element, keys: string[], inherit = false) {
  for (const key of keys) {
    const value = (inherit ? source.closest('[' + key + ']') : source)?.getAttribute(key);

    if (value && !/url\s*\(/i.test(value)) target.setAttribute(key, value);
  }
}

export function layoutRuns(text: Element) {
  if (
    typeof SVGTextContentElement === 'undefined' ||
    !document.body ||
    text.closest('[fill*="url("],[stroke*="url("],clipPath,mask,pattern,[clip-path],[filter],[mask]') ||
    (text.hasAttribute('textLength') && text.childElementCount > 0) ||
    text.querySelector(
      '[fill*="url("],[stroke*="url("],[opacity],[textLength],[lengthAdjust],[filter],[mask],[clip-path],[transform],[display]',
    ) ||
    text.querySelectorAll('*').length > 256 ||
    (text.textContent?.length ?? 0) > 4096
  ) {
    return false;
  }

  const doc = text.ownerDocument;
  const host = document.createElement('div');
  const svg = document.createElementNS(NS.SVG, 'svg');
  const measured = document.createElementNS(NS.SVG, 'text');
  const viewport = text.closest('svg');
  const box = parseViewBox(viewport?.getAttribute('viewBox') ?? null);
  const page = !box && viewport && !viewport.parentElement ? importViewport(viewport) : undefined;

  host.style.cssText =
    'all:initial;position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;contain:strict;width:1px;height:1px';
  host.attachShadow({ mode: 'closed' }).appendChild(svg);
  svg.setAttribute('width', String(box?.[2] ?? page?.width ?? 300));
  svg.setAttribute('height', String(box?.[3] ?? page?.height ?? 150));
  svg.appendChild(measured);
  copy(text, measured, typography, true);
  copy(text, measured, positions);

  const constrained = text.hasAttribute('textLength');

  if (constrained && text.getAttribute('lengthAdjust') !== 'spacingAndGlyphs') copy(text, measured, ['textLength']);

  const chunks: Array<{ node: Element; span: SVGTSpanElement; value: string }> = [];
  const preserve = text.closest('[xml\\:space]')?.getAttributeNS(NS.XML, 'space') === 'preserve';
  let space = true;
  const build = (source: Element, parent: Element, depth: number): boolean => {
    if (depth > 16) return false;

    for (const node of source.childNodes) {
      if (node.nodeType === Node.COMMENT_NODE) continue;

      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        let value = (node.textContent ?? '').replace(/[\t\r\n]/g, ' ');

        if (!preserve) {
          value = value.replace(/ +/g, ' ');

          if (space) value = value.trimStart();
        }

        if (!value) continue;

        space = value.endsWith(' ');

        const span = document.createElementNS(NS.SVG, 'tspan');

        span.textContent = value;
        parent.appendChild(span);
        chunks.push({ node: source, span, value });
        continue;
      }

      const el = node as Element;

      if (!['a', 'textPath', 'tspan'].includes(el.localName)) return false;

      const child = document.createElementNS(NS.SVG, el.localName === 'textPath' ? 'textPath' : 'tspan');

      if (el.localName === 'textPath') {
        const href = reference(el);
        const path = href?.startsWith('#') && doc.getElementById(href.slice(1));

        if (!path || path.localName !== 'path' || path.hasAttribute('pathLength')) return false;

        const guide = document.createElementNS(NS.SVG, 'path');

        guide.id = 'guide-' + svg.childElementCount;
        copy(path, guide, ['d', 'transform']);
        svg.appendChild(guide);
        child.setAttribute('href', '#' + guide.id);
        copy(el, child, ['startOffset', 'side']);
      }

      copy(el, child, [...typography, ...positions]);
      parent.appendChild(child);

      if (!build(el, child, depth + 1)) return false;
    }

    return true;
  };

  if (!build(text, measured, 0) || !chunks.length) return false;

  const last = chunks[chunks.length - 1];

  if (!preserve) {
    last.value = last.value.trimEnd();
    last.span.textContent = last.value;
  }

  measured.setAttributeNS(NS.XML, 'xml:space', 'preserve');

  const group = doc.createElementNS(NS.SVG, 'g');

  copy(text, group, ['transform', 'opacity', 'display']);

  if (text.id) group.id = text.id;

  try {
    document.body.appendChild(host);

    if (constrained && text.getAttribute('lengthAdjust') === 'spacingAndGlyphs') {
      const natural = measured.getComputedTextLength();
      const width = Number(text.getAttribute('textLength'));
      const x = Number(text.getAttribute('x') ?? '0');

      if (!natural || !Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return false;

      const matrix = 'translate(' + x + ' 0) scale(' + width / natural + ' 1) translate(' + -x + ' 0)';

      group.setAttribute('transform', (group.getAttribute('transform') ?? '') + ' ' + matrix);
    }

    for (const { node, span, value } of chunks) {
      if (!value) continue;

      if (span.getNumberOfChars() !== value.length) return false;

      const style = getComputedStyle(span);

      if (!style.fontSize || style.fontVariantCaps !== 'normal') return false;

      // A span's own decoration adds to the lines on its ancestors.
      // Decorations above <text> remain in place for the worker.
      const lines = new Set<string>();

      for (
        let current: Element | null = node;
        current && current !== text.parentElement;
        current = current.parentElement
      ) {
        const value = current.getAttribute('text-decoration-line') ?? current.getAttribute('text-decoration');

        if (value) {
          for (const line of value.trim().split(/\s+/)) lines.add(line);
        }
      }

      const font = ['font-size', 'font-family', 'font-style', 'font-weight', 'letter-spacing'];
      // Beam text does not retain Unicode overrides. Keep measured glyph
      // positions separate so the editor cannot reorder the run a second time.
      const override = node.closest('[unicode-bidi="bidi-override"],[unicode-bidi="isolate-override"]');
      const vertical = style.writingMode.startsWith('vertical');
      const spaced = Boolean(Number.parseFloat(style.wordSpacing));
      let neutral: DOMRect | undefined;

      // Browser start positions follow the requested baseline even though Beam
      // labels always use the alphabetic one. Measure the same font without
      // baseline adjustments to recover the offset in local SVG coordinates.
      if (vertical || (style.dominantBaseline && !['alphabetic', 'auto'].includes(style.dominantBaseline))) {
        const reference = document.createElementNS(NS.SVG, 'text');

        for (const key of font) reference.setAttribute(key, style.getPropertyValue(key));
        reference.textContent = value;
        reference.setAttributeNS(NS.XML, 'xml:space', 'preserve');
        svg.appendChild(reference);
        neutral = reference.getExtentOfChar(0);
      }

      let run: Element | undefined;
      let end: DOMPoint | undefined;
      let previousAngle = 0;

      for (let index = 0; index < value.length; ) {
        const char = String.fromCodePoint(value.codePointAt(index)!);
        const point = span.getStartPositionOfChar(index);
        const next = span.getEndPositionOfChar(index);
        const angle = span.getRotationOfChar(index);

        if (!Number.isFinite(point.x + point.y + angle)) return false;

        // One editable horizontal run can contain adjacent glyphs, including
        // a joined RTL word. Split at measured gaps and vertical advances.
        if (
          !run ||
          !end ||
          override ||
          vertical ||
          angle ||
          previousAngle ||
          Math.hypot(end.x - point.x, end.y - point.y) > 0.02
        ) {
          run = doc.createElementNS(NS.SVG, 'text');
          copy(node, run, paints, true);

          if (lines.size) run.setAttribute('text-decoration', [...lines].join(' '));

          for (const key of font) run.setAttribute(key, style.getPropertyValue(key));

          let { x, y } = point;
          // On a reversed guide a leftward advance is still forward in
          // the rotated glyph's own coordinate system.
          const radians = (angle * Math.PI) / 180;
          const advance = (next.x - x) * Math.cos(radians) + (next.y - y) * Math.sin(radians);
          let anchor = advance < 0 ? 'end' : 'start';

          if (neutral && !angle) {
            const extent = span.getExtentOfChar(index);

            if (vertical) {
              x = extent.x + extent.width / 2;
              y = extent.y + (extent.height - neutral.height) / 2 - neutral.y;
              anchor = 'middle';
            } else {
              y = extent.y - neutral.y;
            }
          }

          run.setAttribute('text-anchor', anchor);
          run.setAttribute('x', String(x));
          run.setAttribute('y', String(y));
          run.setAttributeNS(NS.XML, 'xml:space', 'preserve');

          if (angle) run.setAttribute('transform', 'rotate(' + [angle, x, y].join(' ') + ')');

          group.appendChild(run);
        }

        run.appendChild(doc.createTextNode(char));
        previousAngle = angle;
        end = spaced && /\s/.test(char) ? undefined : next;
        index += char.length;
      }
    }

    if (!group.childElementCount) return false;

    text.replaceWith(group);

    return true;
  } catch {
    return false;
  } finally {
    host.remove();
  }
}
