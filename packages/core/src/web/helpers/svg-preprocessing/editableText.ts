import NS from '@core/app/constants/namespaces';

import { textLength } from './textLength';

// Only the 2D editor asks for these records. No source markup crosses the
// placement boundary: create fresh text and tspan elements from primitive data.
export interface TextPlacement {
  anchor: 'end' | 'middle' | 'start';
  decoration?: string;
  family: string;
  fill: string;
  fillOpacity: number;
  guide?: { d: string; index?: number; offset: number; percent: boolean };
  italic: boolean;
  lineSpacing: number;
  matrix: [number, number, number, number, number, number];
  opacity: number;
  size: number;
  sourceGroups?: string;
  spacing: number;
  stroke: string;
  strokeOpacity: number;
  strokeWidth: number;
  value: string;
  weight: number;
  x: number;
  y: number;
}

export function validPlacement(item: TextPlacement) {
  const paint = /^(?:none|rgb\([\d.]+%, [\d.]+%, [\d.]+%\))$/;

  return (
    (item.decoration === undefined ||
      (typeof item.decoration === 'string' &&
        /^(?:underline|overline|line-through)(?: (?:underline|overline|line-through)){0,2}$/.test(item.decoration))) &&
    (!item.guide ||
      (typeof item.guide.d === 'string' &&
        /^M[\d\s.,+eEMmLlCcSsHhVvAaQqTtZz-]+$/.test(item.guide.d) &&
        (item.guide.index === undefined ||
          (Number.isInteger(item.guide.index) && item.guide.index > 0 && item.guide.index < 60000)) &&
        Number.isFinite(item.guide.offset) &&
        typeof item.guide.percent === 'boolean')) &&
    typeof item.value === 'string' &&
    typeof item.family === 'string' &&
    item.family.length <= 1024 &&
    typeof item.italic === 'boolean' &&
    ['end', 'middle', 'start'].includes(item.anchor) &&
    paint.test(item.fill) &&
    paint.test(item.stroke) &&
    Array.isArray(item.matrix) &&
    item.matrix.length === 6 &&
    item.matrix[0] * item.matrix[3] !== item.matrix[1] * item.matrix[2] &&
    item.weight >= 1 &&
    item.weight <= 1000 &&
    item.size > 0 &&
    item.lineSpacing > 0 &&
    [
      ...item.matrix,
      item.size,
      item.lineSpacing,
      item.weight,
      item.x,
      item.y,
      item.spacing,
      item.opacity,
      item.fillOpacity,
      item.strokeWidth,
      item.strokeOpacity,
    ].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e9)
  );
}

const unsupported = [
  'clipPath',
  'mask',
  'pattern',
  '[clip-path]:not([clip-path="none"])',
  '[mask]:not([mask="none"])',
  '[filter]:not([filter="none"])',
  '[writing-mode]:not([writing-mode="horizontal-tb"])',
  '[direction]:not([direction="ltr"])',
  '[unicode-bidi]:not([unicode-bidi="normal"])',
  '[baseline-shift]',
  '[dominant-baseline]:not([dominant-baseline="auto"])',
  '[alignment-baseline]:not([alignment-baseline="auto"])',
  '[word-spacing]:not([word-spacing="normal"])',
  '[font-variant]:not([font-variant="normal"])',
  '[fill^="url("]',
  '[stroke^="url("]',
].join(',');

// A relative or malformed length can still be laid out as a rich text run.
function editableLength(raw: null | string, em?: number) {
  try {
    return textLength(raw, undefined, em);
  } catch {
    return Number.NaN;
  }
}

// Every Beam line shares one font, x coordinate and line-height multiplier.
// Keep rich text and per-character positioning on the existing outline path.
export function prepareEditableText(text: Element): boolean {
  if (text.closest(unsupported) || text.matches('[rotate],[textLength],[lengthAdjust]')) return false;

  const length = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:px|pt|mm|cm|in|pc|em|%)?$/i;

  if (['x', 'y', 'dx', 'dy'].some((key) => !length.test(text.getAttribute(key)?.trim() ?? '0'))) return false;

  let space: null | string = null;

  for (let node: Element | null = text; node && !space; node = node.parentElement) {
    space = node.getAttributeNS(NS.XML, 'space');
  }

  const preserve = space === 'preserve';
  const normalize = (value: string) =>
    preserve ? value.replace(/[\t\r\n]/g, ' ') : value.replace(/[ \t\n\r]+/g, ' ').trim();
  const spans = Array.from(text.children);

  if (spans.length === 1 && spans[0].localName === 'textPath') {
    const path = spans[0];
    const target = path.getAttribute('href') ?? path.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    const guide = target?.startsWith('#') && text.ownerDocument.getElementById(target.slice(1));

    if (
      !guide ||
      guide.localName !== 'path' ||
      path.childElementCount ||
      Array.from(path.attributes).some((attr) => !['href', 'startOffset'].includes(attr.localName)) ||
      Array.from(text.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) ||
      ['x', 'y', 'dx', 'dy'].some((key) => Number(text.getAttribute(key)))
    ) {
      return false;
    }

    // A forward, start-anchored label beyond an open guide has no
    // visible glyphs. An empty textPath would still affect editor bounds.
    const offset = path.getAttribute('startOffset')?.trim();
    const anchor = text.closest('[text-anchor]')?.getAttribute('text-anchor') ?? 'start';
    const spacing = text.closest('[letter-spacing]')?.getAttribute('letter-spacing') ?? 'normal';

    if (
      offset?.endsWith('%') &&
      Number(offset.slice(0, -1)) >= 100 &&
      anchor === 'start' &&
      (spacing === 'normal' || Number.parseFloat(spacing) >= 0) &&
      !/[zZ]/.test(guide.getAttribute('d') ?? '')
    ) {
      text.remove();

      return true;
    }

    path.textContent = normalize(path.textContent ?? '');
    text.replaceChildren(path);

    return true;
  }

  if (spans.some((span) => !['a', 'tspan'].includes(span.localName) || span.childElementCount)) return false;

  // Inkscape adds non-layout metadata even to plain labels. CSS selectors
  // have already been resolved before examining the individual spans.
  const metadata = new Set(['class', 'id', 'sodipodi:role']);
  const layout = spans.map((span) => span.getAttributeNames().filter((name) => !metadata.has(name)));

  if (layout.some((names) => names.some((name) => !['dy', 'x', 'y'].includes(name)))) {
    return false;
  }

  if (layout.every((names) => !names.length)) {
    text.textContent = normalize(text.textContent ?? '');

    return true;
  }

  if (Array.from(text.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) {
    return false;
  }

  // Parent offsets apply to the first character only. A positioned tspan can
  // reset that coordinate, which a single fixed-x multiline label cannot do.
  if (spans.length > 1 && text.matches('[dx],[dy]')) return false;

  const first = spans[0];
  const x = first.getAttribute('x') ?? text.getAttribute('x') ?? '0';
  const y = first.getAttribute('y') ?? text.getAttribute('y') ?? '0';
  const size = editableLength(
    text.closest('[font-size]:not([font-size="inherit"])')?.getAttribute('font-size') ?? '16',
  );
  let spacing: number | undefined;

  if (!length.test(x) || !length.test(y) || !/^0(?:em|px)?$/.test(first.getAttribute('dy') ?? '0')) return false;

  for (let i = 1; i < spans.length; i++) {
    const span = spans[i];
    const dy = span.getAttribute('dy');
    const absolute = span.getAttribute('y');

    if (span.getAttribute('x') !== x || (dy === null) === (absolute === null)) return false;

    const step =
      dy !== null
        ? editableLength(dy, size) / size
        : (editableLength(absolute, size) - editableLength(y, size)) / (size * i);

    if (!Number.isFinite(step) || step <= 0 || (spacing !== undefined && Math.abs(step - spacing) > 0.00001)) {
      return false;
    }

    spacing = step;
  }

  text.setAttribute('x', x);
  text.setAttribute('y', y);

  if (spacing) text.setAttribute('data-line-spacing', String(spacing));

  text.textContent = spans.map((span) => normalize(span.textContent ?? '')).join('\n');

  return true;
}
