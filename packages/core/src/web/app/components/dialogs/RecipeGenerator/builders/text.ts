import type { Font } from 'fontkit';

import { MAX_TEXT_GRAPHEMES } from '../constants';

/** The parts of a fontkit font the lettering needs */
export type OutlineFont = Pick<Font, 'hasGlyphForCodePoint' | 'layout'>;

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Number of user-perceived characters (grapheme clusters): 工作室 is 3, é made of e + accent is 1 */
export const countGraphemes = (text: string): number => Array.from(segmenter.segment(text)).length;

const LINE_BREAK = /[\n\r\u2028\u2029]/;

/** Whether `text` is one line of at most 40 characters; checked before trimming its ends */
export const isValidTextLine = (text: string): boolean =>
  !LINE_BREAK.test(text) && countGraphemes(text.trim()) <= MAX_TEXT_GRAPHEMES;

// Characters that draw nothing on their own: spaces, soft hyphen, zero-width spaces and joiners,
// word joiner, variation selectors
const INVISIBLE_RANGES: Array<[number, number]> = [
  [0xad, 0xad],
  [0x200b, 0x200f],
  [0x2060, 0x2060],
  [0xfe00, 0xfe0f],
  [0xe0100, 0xe01ef],
];

const isInvisible = (char: string): boolean => {
  const codePoint = char.codePointAt(0)!;

  return /\s/.test(char) || INVISIBLE_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);
};

/** The characters of `text` the font has no glyph for, each listed once */
export const getMissingCharacters = (font: OutlineFont, text: string): string[] => {
  const missing = new Set<string>();

  for (const char of text) {
    if (!isInvisible(char) && !font.hasGlyphForCodePoint(char.codePointAt(0)!)) missing.add(char);
  }

  return [...missing];
};

/**
 * Outlines one line of text with the font's own layout (kerning, ligatures, shaping), as path data in
 * font units with y pointing down and the baseline at y = 0. The caller scales the ink to its box.
 */
export const outlineText = (font: OutlineFont, text: string): string => {
  const run = font.layout(text);
  const glyphs = [...run.glyphs];
  const positions = [...run.positions];

  // fontkit keeps right-to-left runs in logical order; draw them from the left
  if (run.direction === 'rtl') {
    glyphs.reverse();
    positions.reverse();
  }

  let x = 0;
  let pathData = '';

  glyphs.forEach((glyph, index) => {
    const { xAdvance = 0, xOffset = 0, yOffset = 0 } = positions[index] ?? {};

    pathData += glyph.path.transform(1, 0, 0, -1, x + xOffset, -yOffset).toSVG();
    x += xAdvance;
  });

  return pathData;
};
