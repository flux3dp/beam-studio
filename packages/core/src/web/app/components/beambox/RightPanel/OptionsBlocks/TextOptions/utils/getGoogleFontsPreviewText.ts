import { getTextContent } from '@core/app/svgedit/text/textedit/getters';

export const PREVIEW_TEXT_MAX_LENGTH = 30;

const splitGraphemes = (text: string): string[] => {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment);
  }

  return Array.from(text);
};

/**
 * Initial preview text for the Google Fonts panel: the content of the one selected text (text on a
 * path included), manual line breaks and tabs collapsed to one space, fit-text soft wraps kept
 * continuous, trimmed and cut to the first 30 user-perceived characters. Empty for several texts.
 */
export const getGoogleFontsPreviewText = (textElements: SVGTextElement[]): string => {
  if (textElements.length !== 1) return '';

  const [text] = textElements;
  const textPath = text.querySelector('textPath');
  const mixed = Array.from(text.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
  );
  // getTextContent merges fit-text wrapped tspans and joins manual lines with \n
  // SVG labels can also mix literal text nodes with inline spans.
  const content = textPath
    ? (textPath.textContent ?? '')
    : (mixed ? text.textContent : getTextContent(text)) || text.textContent || '';
  const normalized = content.replace(/[\r\n\u0085\t]+/g, ' ').trim();

  return splitGraphemes(normalized).slice(0, PREVIEW_TEXT_MAX_LENGTH).join('').trim();
};

export default getGoogleFontsPreviewText;
