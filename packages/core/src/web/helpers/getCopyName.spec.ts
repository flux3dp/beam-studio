import en from '@core/app/lang/en';
import zhTw from '@core/app/lang/zh-tw';

const mockLang = { current: en };

jest.mock('@core/helpers/i18n', () => ({
  get lang() {
    return mockLang.current;
  },
}));

import getCopyName from './getCopyName';

describe('getCopyName', () => {
  beforeEach(() => {
    mockLang.current = en;
  });

  test('the first copy takes the plain copy name', () => {
    expect(getCopyName('Layer 1', () => false)).toBe('Layer 1 copy');
  });

  test('later copies count from 2, skipping every name in use', () => {
    const taken = new Set(['Canvas 1 copy', 'Canvas 1 copy 2', 'Canvas 1 copy 3']);

    expect(getCopyName('Canvas 1', (name) => taken.has(name))).toBe('Canvas 1 copy 4');
  });

  test('a free gap is used before a higher number', () => {
    const taken = new Set(['Layer 1 copy', 'Layer 1 copy 3']);

    expect(getCopyName('Layer 1', (name) => taken.has(name))).toBe('Layer 1 copy 2');
  });

  test('a copy of a copy names its source as it is', () => {
    expect(getCopyName('Layer 1 copy', () => false)).toBe('Layer 1 copy copy');
  });

  test('a name with a percent sign stays as typed', () => {
    expect(getCopyName('50% gray', () => false)).toBe('50% gray copy');
  });

  test('uses the interface language for both forms', () => {
    mockLang.current = zhTw;

    const taken = new Set(['圖層 1 副本']);

    expect(getCopyName('圖層 1', () => false)).toBe('圖層 1 副本');
    expect(getCopyName('圖層 1', (name) => taken.has(name))).toBe('圖層 1 副本 2');
  });
});
