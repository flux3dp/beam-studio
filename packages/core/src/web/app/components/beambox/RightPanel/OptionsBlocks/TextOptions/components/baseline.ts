import constant from '@core/app/actions/beambox/constant';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import {
  getColumnCount,
  getFontSize,
  getIsVertical,
  getLineSpacing,
  isFitText,
  isParamsLabel,
} from '@core/app/svgedit/text/textedit/getters';

export const pitchFontMm = (element: SVGTextElement): null | number => {
  if (
    !element.isConnected ||
    element.children.length < 2 ||
    // Use only numeric or px sizes the spacing controls can round-trip.
    element.style.fontSize ||
    !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:px)?$/i.test(element.getAttribute('font-size')?.trim() ?? '') ||
    element.hasAttribute('data-textpath') ||
    element.hasAttribute('data-vt-type') ||
    getIsVertical(element) ||
    isFitText(element) ||
    isParamsLabel(element) ||
    getColumnCount(element) !== null
  ) {
    return null;
  }

  // This converter edits a single ratio. Imported baselines may not match
  // that ratio, or may be positioned relative to the preceding line.
  const firstY = element.firstElementChild?.getAttribute('y');
  const size = getFontSize(element);
  const pitch = getLineSpacing(element) * size;
  let index = 0;

  for (let span = element.firstElementChild; span; span = span.nextElementSibling) {
    const y = span.getAttribute('y');

    if (
      span.localName !== 'tspan' ||
      span.childElementCount ||
      span.hasAttribute('font-size') ||
      span.hasAttribute('style') ||
      span.hasAttribute('transform') ||
      span.hasAttribute('dy') ||
      (firstY === null) !== (y === null)
    ) {
      return null;
    }

    if (y !== null) {
      // Both SVG baselines are rounded to hundredths of a scene unit.
      const error = Math.abs(Number(y) - Number(firstY) - pitch * index);

      if (!Number.isFinite(error) || error > 0.010001) return null;
    }

    index++;
  }

  // The SVG transform list excludes individual CSS transform properties.
  // Inspect inline styles up to the canvas without requesting computed layout.
  for (let node: Element | null = element; node && node.id !== 'svgcontent'; node = node.parentElement) {
    const { style } = node as SVGElement;

    if (style.scale || style.transform || style.rotate || style.zoom) return null;
  }

  const { a, b, c, d } = matrixToCanvas(element);

  if (![Math.hypot(a, b) - 1, Math.hypot(c, d) - 1, a * c + b * d].every((v) => Math.abs(v) < 1e-6)) return null;

  const mm = size / constant.dpmm;

  return Number.isFinite(mm) && mm > 0 ? mm : null;
};

export const convertPitch = (fontMm: number, draft: string) => {
  const value = draft.trim().replace(',', '.');

  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;

  const requested = Number(value);
  // Divide after scaling to avoid losing the half step (28.9 / 20 * 100 is just below 144.5).
  const hundredths = (requested * 100) / fontMm;
  const ratio = Math.round(hundredths + Number.EPSILON * hundredths) / 100;

  if (
    requested < fontMm * 0.8 - 1e-10 ||
    ratio < 0.8 ||
    !Number.isSafeInteger(Math.round(ratio * 100)) ||
    !Number.isFinite(fontMm * ratio)
  ) {
    return null;
  }

  return { mm: fontMm * ratio, ratio };
};
