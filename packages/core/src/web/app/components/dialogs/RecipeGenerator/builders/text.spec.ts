import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { Font } from 'fontkit';
import { create } from 'fontkit';
import paper from 'paper';

import type { OutlineFont } from './text';
import { countGraphemes, getMissingCharacters, isValidTextLine, outlineText } from './text';

// a real face bundled with the app: Latin only, no CJK
const montserrat = create(
  readFileSync(resolve(__dirname, '../../../../../assets/assets/fonts/Montserrat-Medium.ttf')),
) as Font;

describe('countGraphemes / isValidTextLine', () => {
  test('counts user-perceived characters', () => {
    expect(countGraphemes('Studio 12')).toBe(9);
    expect(countGraphemes('工作室')).toBe(3);
    // e + combining acute accent
    expect(countGraphemes('Café')).toBe(4);
  });

  test('one line of at most 40 characters, ends trimmed first', () => {
    expect(isValidTextLine('a'.repeat(40))).toBe(true);
    expect(isValidTextLine(`  ${'a'.repeat(40)}  `)).toBe(true);
    expect(isValidTextLine('a'.repeat(41))).toBe(false);
    expect(isValidTextLine('工'.repeat(40))).toBe(true);
    expect(isValidTextLine('Studio\n12')).toBe(false);
    expect(isValidTextLine('Studio\r12')).toBe(false);
  });
});

describe('getMissingCharacters', () => {
  test('nothing missing for a Latin name in a Latin face', () => {
    expect(getMissingCharacters(montserrat, 'Studio 12')).toEqual([]);
  });

  test('lists each character the face cannot draw once', () => {
    expect(getMissingCharacters(montserrat, '工作室 工')).toEqual(['工', '作', '室']);
  });

  test('ignores spaces, joiners and variation selectors', () => {
    const font: OutlineFont = { hasGlyphForCodePoint: () => false, layout: jest.fn() };

    expect(getMissingCharacters(font, ' ‍️')).toEqual([]);
  });
});

describe('outlineText', () => {
  beforeAll(() => paper.setup(document.createElement('canvas')));

  test('outlines a real face in reading order, y down, on the baseline', () => {
    const pathData = outlineText(montserrat, 'Studio 12');
    const bounds = new paper.CompoundPath({ insert: false, pathData }).bounds;
    const studio = new paper.CompoundPath({ insert: false, pathData: outlineText(montserrat, 'Studio') }).bounds;

    expect(pathData).not.toBe('');
    // capitals stand above the baseline (negative y), about 0.7 em in this face
    expect(bounds.top).toBeLessThan(-0.6 * montserrat.unitsPerEm);
    expect(bounds.bottom).toBeGreaterThan(-0.05 * montserrat.unitsPerEm);
    expect(bounds.bottom).toBeLessThan(0.05 * montserrat.unitsPerEm);
    // the digits come after the word
    expect(bounds.width).toBeGreaterThan(studio.width * 1.3);
    expect(bounds.left).toBeCloseTo(studio.left);
  });

  test('advances each glyph by the layout and draws right-to-left runs from the left', () => {
    const glyph = (name: string) => ({
      path: { transform: (...m: number[]) => ({ toSVG: () => `${name}@${m.join(',')};` }) },
    });
    const font = {
      hasGlyphForCodePoint: () => true,
      layout: () => ({
        direction: 'rtl',
        glyphs: [glyph('a'), glyph('b')],
        positions: [
          { xAdvance: 100, xOffset: 0, yOffset: 0 },
          { xAdvance: 50, xOffset: 5, yOffset: 10 },
        ],
      }),
    } as unknown as OutlineFont;

    expect(outlineText(font, 'ab')).toBe('b@1,0,0,-1,5,-10;a@1,0,0,-1,50,0;');
  });
});
