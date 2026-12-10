import formatPreviewDuration from './formatPreviewDuration';

const mockLang = { monitor: { hour: 'h', minute: 'm', second: 's' } };

jest.mock('@core/helpers/i18n', () => ({
  get lang() {
    return mockLang;
  },
}));

describe('formatPreviewDuration', () => {
  afterEach(() => {
    mockLang.monitor = { hour: 'h', minute: 'm', second: 's' };
  });

  it('uses the zh-TW units', () => {
    mockLang.monitor = { hour: '小時', minute: '分', second: '秒' };

    expect(formatPreviewDuration(87 / 60)).toBe('1 分 27 秒');
    expect(formatPreviewDuration(0)).toBe('0 秒');
  });

  it('keeps the English output', () => {
    expect(formatPreviewDuration(87 / 60)).toBe('1 m 27 s');
    expect(formatPreviewDuration(0.5)).toBe('30 s');
    expect(formatPreviewDuration(0)).toBe('0 s');
    expect(formatPreviewDuration(0.001)).toBe('0 s');
    expect(formatPreviewDuration(88)).toBe('1 h 28 m');
  });
});
