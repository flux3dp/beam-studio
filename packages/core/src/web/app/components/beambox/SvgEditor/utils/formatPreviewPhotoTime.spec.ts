import langEn from '@core/app/lang/en';
import langZhTw from '@core/app/lang/zh-tw';

import formatPreviewPhotoTime, { formatPreviewPhotoTimeShort } from './formatPreviewPhotoTime';

// 2026-12-10 09:10 in Asia/Taipei (the test time zone)
const T0 = Date.UTC(2026, 11, 10, 1, 10, 0);
const en = langEn.canvas_control;
const zhTw = langZhTw.canvas_control;

describe('test formatPreviewPhotoTime', () => {
  it('should format a single time', () => {
    expect(formatPreviewPhotoTime({ first: T0, last: T0 }, en, 'en')).toBe('Preview photo · Dec 10 9:10 AM');
    expect(formatPreviewPhotoTime({ first: T0, last: T0 }, zhTw, 'zh-TW')).toBe('預覽照片 · 12月10日 上午9:10');
  });

  it('should use the single form when the range is within one minute', () => {
    expect(formatPreviewPhotoTime({ first: T0, last: T0 + 59_000 }, en, 'en')).toBe('Preview photo · Dec 10 9:10 AM');
  });

  it('should format a same-day range', () => {
    const value = { first: T0, last: T0 + 14 * 60_000 };

    expect(formatPreviewPhotoTime(value, en, 'en')).toBe('Preview photos · Dec 10 9:10 AM–9:24 AM');
    expect(formatPreviewPhotoTime(value, zhTw, 'zh-TW')).toBe('多張預覽照片 · 12月10日 上午9:10–上午9:24');
  });

  it('should show both dates across midnight', () => {
    const value = { first: T0 + 14 * 3600_000, last: T0 + 16 * 3600_000 };

    expect(formatPreviewPhotoTime(value, en, 'en')).toBe('Preview photos · Dec 10 11:10 PM–Dec 11 1:10 AM');
  });

  it('should format unknown time', () => {
    expect(formatPreviewPhotoTime('unknown', en, 'en')).toBe('Preview photo · Time unavailable');
    expect(formatPreviewPhotoTime('unknown', zhTw, 'zh-TW')).toBe('預覽照片 · 無拍攝時間');
  });
});

describe('test formatPreviewPhotoTimeShort', () => {
  it('should give the same moment without the label', () => {
    expect(formatPreviewPhotoTimeShort({ first: T0, last: T0 + 59_000 }, en, 'en')).toBe('Dec 10 9:10 AM');
    expect(formatPreviewPhotoTimeShort({ first: T0, last: T0 }, zhTw, 'zh-TW')).toBe('12月10日 上午9:10');
    expect(formatPreviewPhotoTimeShort({ first: T0, last: T0 + 14 * 60_000 }, en, 'en')).toBe('Dec 10 9:10 AM–9:24 AM');
    expect(formatPreviewPhotoTimeShort({ first: T0 + 14 * 3600_000, last: T0 + 16 * 3600_000 }, en, 'en')).toBe(
      'Dec 10 11:10 PM–Dec 11 1:10 AM',
    );
  });

  it('should say the time is unavailable', () => {
    expect(formatPreviewPhotoTimeShort('unknown', en, 'en')).toBe('Time unavailable');
    expect(formatPreviewPhotoTimeShort('unknown', zhTw, 'zh-TW')).toBe('無拍攝時間');
  });
});
