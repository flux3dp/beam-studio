const mockGetObjectLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (...args: any[]) => mockGetObjectLayer(...args),
}));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

import { getConvertBlockReason } from './convertCheck';

const build = (markup: string): Element[] => {
  document.body.innerHTML = `<svg>${markup}</svg>`;

  return Array.from(document.querySelector('svg')!.children);
};

describe('getConvertBlockReason', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetObjectLayer.mockReturnValue({ title: 'Cut' });
    mockIsInnerEngravingActive.mockReturnValue(false);
  });

  test('allows elements of one layer', () => {
    expect(getConvertBlockReason(build('<rect /><path />'))).toBeNull();
  });

  test('blocks an empty selection', () => {
    expect(getConvertBlockReason([])).toBe('empty');
  });

  test('blocks an instance or a group containing one', () => {
    expect(getConvertBlockReason(build('<g data-symbol-instance="i"><rect /></g>'))).toBe('contains_symbol');
    expect(getConvertBlockReason(build('<g><g data-symbol-instance="i" /></g>'))).toBe('contains_symbol');
  });

  test('blocks pass-through objects', () => {
    expect(getConvertBlockReason(build('<g data-pass-through="1" />'))).toBe('pass_through');
    expect(getConvertBlockReason(build('<g><image data-pass-through="1" /></g>'))).toBe('pass_through');
  });

  test('allows elements of several layers: they make a multi-layer symbol', () => {
    mockGetObjectLayer.mockReturnValueOnce({ title: 'Cut' }).mockReturnValueOnce({ title: 'Engrave' });
    expect(getConvertBlockReason(build('<rect /><path />'))).toBeNull();
  });

  test('blocks elements without a layer', () => {
    mockGetObjectLayer.mockReturnValueOnce(null);
    expect(getConvertBlockReason(build('<rect />'))).toBe('no_layer');
  });

  test('blocks everything on the inner engraving canvas', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);
    expect(getConvertBlockReason(build('<rect />'))).toBe('inner_engraving');
  });
});
