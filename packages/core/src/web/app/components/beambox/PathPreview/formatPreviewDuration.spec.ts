import formatPreviewDuration, {
  formatPreviewClock,
  splitPreviewDuration,
  toDisplaySeconds,
} from './formatPreviewDuration';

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

describe('toDisplaySeconds', () => {
  it('matches what formatDuration shows', () => {
    expect(toDisplaySeconds(59.6)).toBe(60);
    expect(toDisplaySeconds(59.4)).toBe(59);
    expect(toDisplaySeconds(87.9)).toBe(87);
    expect(toDisplaySeconds(0)).toBe(0);
    expect(toDisplaySeconds(Number.NaN)).toBe(0);
  });
});

describe('splitPreviewDuration', () => {
  afterEach(() => {
    mockLang.monitor = { hour: 'h', minute: 'm', second: 's' };
  });

  it('splits the total so cut and travel add up to it', () => {
    expect(splitPreviewDuration(87.6, 55 / 88)).toEqual({ cut: '54 s', total: '1 m 27 s', travel: '33 s' });
  });

  it('keeps the total text of formatPreviewDuration', () => {
    [0.4, 12.5, 59.6, 87.6, 3599.9, 5280.4].forEach((seconds) => {
      expect(splitPreviewDuration(seconds, 0.3).total).toBe(formatPreviewDuration(seconds / 60));
    });
  });

  it('shows zero parts for an empty job', () => {
    expect(splitPreviewDuration(0, 0)).toEqual({ cut: '0 s', total: '0 s', travel: '0 s' });
  });

  it('counts everything as travel when the share is not a number', () => {
    expect(splitPreviewDuration(87.6, Number.NaN)).toEqual({ cut: '0 s', total: '1 m 27 s', travel: '1 m 27 s' });
  });

  it('clamps the share', () => {
    expect(splitPreviewDuration(30, 2)).toEqual({ cut: '30 s', total: '30 s', travel: '0 s' });
  });

  it('uses the zh-TW units', () => {
    mockLang.monitor = { hour: '小時', minute: '分', second: '秒' };

    expect(splitPreviewDuration(87.6, 55 / 88)).toEqual({ cut: '54 秒', total: '1 分 27 秒', travel: '33 秒' });
  });
});

describe('formatPreviewClock', () => {
  it('formats the timeline clock', () => {
    expect(formatPreviewClock(0)).toBe('0:00');
    expect(formatPreviewClock(59)).toBe('0:59');
    expect(formatPreviewClock(59.6)).toBe('1:00');
    expect(formatPreviewClock(60)).toBe('1:00');
    expect(formatPreviewClock(87.9)).toBe('1:27');
    expect(formatPreviewClock(3605)).toBe('1:00:05');
    expect(formatPreviewClock(4271)).toBe('1:11:11');
  });
});

test('long jobs keep the seconds that distinguish the part durations from the total', () => {
  expect(splitPreviewDuration(3661, 0.5)).toEqual({ cut: '30 m 31 s', total: '1 h 1 m 1 s', travel: '30 m 30 s' });
});

test('an unavailable time estimate does not display a NaN hour count', () => {
  expect(splitPreviewDuration(Infinity, 0.5)).toEqual({ cut: '0 s', total: '0 s', travel: '0 s' });
});
