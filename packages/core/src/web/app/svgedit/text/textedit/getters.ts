import { getCurText } from './curText';
import { hasInlineRuns, inlineRows, rowContent } from './inlineText';

export const getFontFamily = (elem: SVGTextElement): string => {
  return elem.getAttribute('font-family') ?? getCurText().font_family;
};

/**
 * @deprecated
 * Returns the font family data of element
 * Used for mac, because we set font-family to font postscript name
 */
export const getFontFamilyData = (elem: SVGTextElement): string => {
  const dataFontFamily = elem.getAttribute('data-font-family');

  if (!dataFontFamily) return getFontFamily(elem);

  return dataFontFamily;
};

export const getFontPostscriptName = (elem: SVGTextElement): string => {
  return elem.getAttribute('font-postscript') ?? getCurText().font_postscriptName;
};

// CSS absolute lengths resolve to 96 SVG user units per inch. Numeric Beam
// values and px values need no conversion or computed style measurement.
const units: Record<string, number> = {
  cm: 96 / 2.54,
  in: 96,
  mm: 96 / 25.4,
  pc: 16,
  pt: 96 / 72,
  q: 96 / 101.6,
};

const absoluteLength = (value: string): number => {
  const amount = Number.parseFloat(value);

  if (!/[a-z]$/i.test(value)) return amount;

  const suffix = value.match(/[a-z]+$/i)?.[0].toLowerCase() ?? '';

  return amount * (units[suffix] ?? 1);
};

export const getFontSize = (elem: SVGTextElement): number => {
  const fontSize = elem.getAttribute('font-size');

  if (!fontSize) return Number(getCurText().font_size);

  return absoluteLength(fontSize.trim());
};

export const getFontWeight = (elem: SVGTextElement): number => {
  return Number(elem.getAttribute('font-weight'));
};

export const getIsVertical = (elem: SVGTextElement): boolean => {
  return elem.getAttribute('data-verti') === 'true';
};

export const getItalic = (elem: SVGTextElement): boolean => {
  return elem.getAttribute('font-style') === 'italic';
};

export const getLetterSpacing = (elem: SVGTextElement): number => {
  const value = elem.getAttribute('letter-spacing')?.trim().toLowerCase();

  if (!value || value === 'normal') return 0;

  if (value.endsWith('em')) return Number.parseFloat(value);

  const spacing = absoluteLength(value);
  const fontSize = getFontSize(elem);

  return Number.isFinite(spacing) && fontSize > 0 ? spacing / fontSize : 0;
};

export const getLineSpacing = (elem: SVGTextElement): number => {
  return Number.parseFloat(elem.getAttribute('data-line-spacing') || '1');
};

export const getColumnCount = (elem: SVGTextElement): null | number => {
  const value = elem.getAttribute('data-column-count');

  if (value === null) return null;

  const columnCount = Number(value);

  return Number.isInteger(columnCount) && columnCount > 0 ? columnCount : null;
};

export const isFitText = (elem: Element): boolean => {
  return !!elem.getAttribute('data-fit-text') && !elem.getAttribute('data-textpath');
};

export const isParamsLabel = (elem: Element): boolean => {
  return !!elem.getAttribute('data-params-label');
};

export const getFitTextSize = (elem: Element): number => {
  return Number.parseFloat(elem.getAttribute('data-fit-text-size') || '0');
};

export type FitTextAlign = 'end' | 'justify' | 'middle' | 'start';

export const getFitTextAlign = (elem: Element): FitTextAlign => {
  const val = elem.getAttribute('data-fit-text-align');

  if (val === 'middle' || val === 'end' || val === 'justify') return val;

  return 'start';
};

export const getTextContent = (elem: SVGTextElement): string => {
  const children = Array.from(elem.childNodes);
  const tspans = children.filter((child): child is Element => child.nodeName === 'tspan');

  if (tspans.length === 0) {
    return children.map((child) => (child.nodeType === Node.TEXT_NODE ? child.nodeValue : '')).join('');
  }

  if (hasInlineRuns(elem, tspans)) return inlineRows(elem).map(rowContent).join('\n');

  const manualLines: string[] = [];
  let currentLine = '';

  for (const [index, tspan] of tspans.entries()) {
    if (tspan.getAttribute('data-wrapped')) {
      currentLine += tspan.textContent ?? '';
    } else {
      if (index > 0) {
        manualLines.push(currentLine);
      }

      currentLine = tspan.textContent ?? '';
    }
  }
  manualLines.push(currentLine);

  return manualLines.join('\n');
};
