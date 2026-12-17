import { getGoogleFontsPreviewText } from './getGoogleFontsPreviewText';

const NS = 'http://www.w3.org/2000/svg';

const createText = (lines: Array<[string, boolean?]>): SVGTextElement => {
  const text = document.createElementNS(NS, 'text') as SVGTextElement;

  lines.forEach(([content, isWrapped]) => {
    const tspan = document.createElementNS(NS, 'tspan');

    tspan.textContent = content;

    if (isWrapped) tspan.setAttribute('data-wrapped', '1');

    text.appendChild(tspan);
  });

  return text;
};

describe('getGoogleFontsPreviewText', () => {
  test('keeps text outside inline spans in the selected sample', () => {
    const text = document.createElementNS(NS, 'text');

    text.innerHTML = 'Order <tspan>FLUX</tspan> today';
    expect(getGoogleFontsPreviewText([text])).toBe('Order FLUX today');
  });

  test('should use the text of a single plain text and trim it', () => {
    expect(getGoogleFontsPreviewText([createText([['  Hello 雷射  ']])])).toBe('Hello 雷射');
  });

  test('should replace manual line breaks and tabs with one space', () => {
    expect(getGoogleFontsPreviewText([createText([['Line\tone'], [''], ['Line two']])])).toBe('Line one Line two');
  });

  test('should keep fit-text soft wraps continuous', () => {
    expect(getGoogleFontsPreviewText([createText([['Wrapped wo'], ['rd', true], ['Next']])])).toBe('Wrapped word Next');
  });

  test('should read the content of text on a path', () => {
    const text = document.createElementNS(NS, 'text') as SVGTextElement;
    const textPath = document.createElementNS(NS, 'textPath');

    textPath.textContent = 'On a path';
    text.appendChild(textPath);

    expect(getGoogleFontsPreviewText([text])).toBe('On a path');
  });

  test('should keep the first 30 characters', () => {
    expect(getGoogleFontsPreviewText([createText([['abcdefghijklmnopqrstuvwxyz0123456789']])])).toBe(
      'abcdefghijklmnopqrstuvwxyz0123',
    );
  });

  test('should not split an emoji sequence at the limit', () => {
    const family = '👨‍👩‍👧';
    const result = getGoogleFontsPreviewText([createText([[`${'a'.repeat(29)}${family}xyz`]])]);

    expect(result).toBe(`${'a'.repeat(29)}${family}`);
  });

  test('should return an empty string for several texts, no text or blank text', () => {
    expect(getGoogleFontsPreviewText([createText([['a']]), createText([['b']])])).toBe('');
    expect(getGoogleFontsPreviewText([])).toBe('');
    expect(getGoogleFontsPreviewText([createText([['  '], ['\t']])])).toBe('');
  });
});
