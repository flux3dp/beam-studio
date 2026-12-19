import { getStorage, setStorage } from '@core/app/stores/storageStore';
import i18n from '@core/helpers/i18n';

import { parseMm, RECIPES } from './recipes';

const COASTER_RANGE = { max: 150, min: 40 };

describe('parseMm', () => {
  test.each([
    ['90', 90],
    ['40', 40],
    ['150', 150],
    [' 90.5 ', 90.5],
    ['90,5', 90.5],
    ['.5e', null],
  ])('reads %p', (input, expected) => {
    if (expected === null) expect(parseMm(input, COASTER_RANGE)).toEqual({ code: 'range', ...COASTER_RANGE });
    else expect(parseMm(input, COASTER_RANGE)).toBe(expected);
  });

  test.each(['39', '151', '39.9', '', '   ', 'abc', '-50', '9O'])('explains the inclusive range for %p', (input) => {
    expect(parseMm(input, COASTER_RANGE)).toEqual({ code: 'range', max: 150, min: 40 });
  });

  test('allows one decimal place', () => {
    expect(parseMm('90.25', COASTER_RANGE)).toEqual({ code: 'decimal' });
  });
});

describe('coaster recipe', () => {
  const { getDefaults, getDimensions, parse } = RECIPES.coaster;

  test('defaults: a 90 mm circle with the leaf, no text, the default font', () => {
    expect(getDefaults()).toEqual({ font: null, motif: 'leaf', shape: 'circle', size: '90', text: '' });
    expect(getDefaults()).not.toBe(getDefaults());
  });

  test('parses a valid form, trimming the text', () => {
    expect(parse({ ...getDefaults(), shape: 'rounded-square', size: '80', text: '  Tea  ' })).toEqual({
      ok: true,
      values: { font: null, motif: 'leaf', shape: 'rounded-square', sizeMm: 80, text: 'Tea' },
    });
  });

  test('blank text is no text', () => {
    expect(parse({ ...getDefaults(), text: '   ' })).toMatchObject({ ok: true, values: { text: '' } });
  });

  test('reports every invalid field at once', () => {
    expect(parse({ ...getDefaults(), size: '151', text: 'a'.repeat(41) })).toEqual({
      issues: { size: { code: 'range', max: 150, min: 40 }, text: { code: 'text_format' } },
      ok: false,
    });
  });

  test('dimensions follow the size field and stay unknown while it is invalid', () => {
    expect(getDimensions({ ...getDefaults(), size: '80' })).toEqual({ heightMm: 80, widthMm: 80 });
    expect(getDimensions({ ...getDefaults(), size: '' })).toBeNull();
  });
});

describe('nameplate recipe', () => {
  const { getDefaults, getDimensions, parse } = RECIPES.nameplate;

  test('defaults: 120 × 40 mm, no holes, the localized sample name', () => {
    expect(getDefaults()).toEqual({ font: null, height: '40', holes: 'none', text: 'Studio', width: '120' });
  });

  test('the starter name uses a CJK face when the web default lacks CJK glyphs', () => {
    const previous = getStorage('default-font');
    const locale = jest.spyOn(i18n, 'getActiveLang').mockReturnValue('zh-tw');

    try {
      setStorage('default-font', { family: 'Noto Sans', postscriptName: 'NotoSans-Regular', style: 'Regular' });
      expect(getDefaults().font).toEqual({ family: 'Noto Sans TC', postscriptName: 'NotoSansTC-Regular' });
      setStorage('default-font', { family: 'User Font', postscriptName: 'UserFont-Regular', style: 'Regular' });
      expect(getDefaults().font).toBeNull();
    } finally {
      locale.mockRestore();
      setStorage('default-font', previous);
    }
  });

  test('a name is required', () => {
    expect(parse({ ...getDefaults(), text: '' })).toEqual({ issues: { text: { code: 'required' } }, ok: false });
    expect(parse({ ...getDefaults(), text: '   ' })).toEqual({ issues: { text: { code: 'required' } }, ok: false });
  });

  test('checks both sizes against their own ranges', () => {
    expect(parse({ ...getDefaults(), height: '81', width: '59' })).toEqual({
      issues: { height: { code: 'range', max: 80, min: 20 }, width: { code: 'range', max: 200, min: 60 } },
      ok: false,
    });
  });

  test('parses a valid form', () => {
    expect(parse({ ...getDefaults(), holes: 'pair', text: ' Studio 12 ' })).toEqual({
      ok: true,
      values: { font: null, heightMm: 40, holes: 'pair', text: 'Studio 12', widthMm: 120 },
    });
    expect(getDimensions(getDefaults())).toEqual({ heightMm: 40, widthMm: 120 });
  });
});
