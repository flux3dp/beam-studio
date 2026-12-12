const numberSyntax = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

export const parseViewBox = (attribute: null | string): null | number[] => {
  if (!attribute) return null;

  const parts = attribute.trim().split(/\s*,\s*|\s+/);

  if (parts.length !== 4 || parts.some((part) => !numberSyntax.test(part))) return null;

  const values = parts.map(Number);

  return values.every(Number.isFinite) && values[2] > 0 && values[3] > 0 ? values : null;
};

const parseLength = (raw: string) => {
  const match = raw.trim().match(/^(.+?)\s*(mm|cm|in|pt|pc|q|px)?$/i);

  if (!match || !numberSyntax.test(match[1])) return null;

  const value = Number(match[1]);
  const unit = (match[2] ?? '').toLowerCase();

  if (!Number.isFinite(value) || value <= 0) throw new Error('Invalid SVG viewport size');

  return unit === 'q' ? { unit: 'mm', value: value / 4 } : { unit, value };
};

// Keep the divider's 72 dpi convention. In particular a viewBox alone does not declare a physical size.
export function normalizeViewport(root: Element): boolean {
  const rawViewBox = root.getAttribute('viewBox');
  const viewBox = parseViewBox(rawViewBox);
  let changed = false;

  if (rawViewBox !== null && !viewBox) throw new Error('Invalid SVG viewBox');

  if (viewBox && rawViewBox !== viewBox.join(' ')) {
    root.setAttribute('viewBox', viewBox.join(' '));
    changed = true;
  }

  const dimensions = ['width', 'height'] as const;
  const inline = (root as SVGSVGElement).style;
  const raw = dimensions.map((key) => inline?.getPropertyValue(key) || root.getAttribute(key) || '');
  const lengths = raw.map(parseLength);

  for (const [i, key] of dimensions.entries()) {
    let length = lengths[i];
    const other = lengths[1 - i];

    // Do not replace percentages with a guessed drawing unit when both dimensions are relative.
    if (!length && viewBox && other && /^(?:auto|100%)?$/i.test(raw[i].trim())) {
      length = { unit: other.unit, value: other.value * (viewBox[i + 2] / viewBox[3 - i]) };
    }

    if (!length) continue;

    if (!Number.isFinite(length.value) || length.value <= 0) throw new Error('Invalid SVG viewport ratio');

    const value = String(length.value) + length.unit;

    if (raw[i] === value) continue;

    if (inline?.getPropertyValue(key)) {
      inline.setProperty(key, value, inline.getPropertyPriority(key));
    } else {
      root.setAttribute(key, value);
    }

    changed = true;
  }

  return changed;
}

/**
 * Cairo represents a fully painted viewport as a rectangle with a 10% margin on every side.
 * The outer SVG clips it in a viewer, but the editor extracts its contents into a symbol.
 * Correct only the exact divider signature, leaving oversize paths, strokes and user transforms alone.
 */
export function normalizeDividedBackground(root: Element, strokes?: Element): void {
  const box = parseViewBox(root.getAttribute('viewBox'));

  if (!box || box[0] !== 0 || box[1] !== 0) return;

  const [, , width, height] = box;

  if (Number(root.getAttribute('width')) !== width || Number(root.getAttribute('height')) !== height) return;

  // The separate fill surface truncates dimensions to whole canvas units. Its paired stroke
  // surface still reports the exact dimensions, including when the stroke document is empty.
  const precise = strokes && parseViewBox(strokes.getAttribute('viewBox'));
  const usePrecise =
    precise &&
    precise[0] === 0 &&
    precise[1] === 0 &&
    precise[2] >= width &&
    precise[2] - width <= 1 &&
    precise[3] >= height &&
    precise[3] - height <= 1;
  const expected = [-width / 10, -height / 10, 1.2 * width, 1.2 * height];

  for (const rect of root.children) {
    if (rect.localName !== 'rect') continue;

    const fill = rect.getAttribute('fill') ?? '';

    if (!/^(?:rgb\([\d%. ,]+\)|url\(#(?:linear|radial)-pattern-\d+\))$/.test(fill)) continue;

    if (
      Array.from(rect.attributes).some(
        ({ name }) => !['fill', 'fill-opacity', 'height', 'width', 'x', 'y'].includes(name),
      )
    ) {
      continue;
    }

    const dimensions = ['x', 'y', 'width', 'height'].map((name) => Number(rect.getAttribute(name)));

    if (!dimensions.every((value, index) => Math.abs(value - expected[index]) < 0.000002)) continue;

    rect.setAttribute('x', '0');
    rect.setAttribute('y', '0');
    rect.setAttribute('width', String(usePrecise ? precise[2] : width));
    rect.setAttribute('height', String(usePrecise ? precise[3] : height));
  }
}
