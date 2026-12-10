import { buildTimeLabels, formatCopyTime } from './formatCopyTime';

// tests run in Asia/Taipei
const now = new Date('2026-12-10T15:00:00+08:00').getTime();
const at = (iso: string) => new Date(`${iso}+08:00`).getTime();

describe('formatCopyTime', () => {
  it('names today and yesterday in the interface language', () => {
    expect(formatCopyTime(at('2026-12-10T14:32:00'), { locale: 'en', now })).toBe('Today, 2:32 PM');
    expect(formatCopyTime(at('2026-12-09T09:10:00'), { locale: 'en', now })).toBe('Yesterday, 9:10 AM');
    expect(formatCopyTime(at('2026-12-10T14:32:00'), { locale: 'zh-Hant', now })).toBe('今天 下午2:32');
  });

  it('shows the date for older copies, with the year once it is not this one', () => {
    expect(formatCopyTime(at('2026-12-03T09:10:00'), { locale: 'en', now })).toBe('Dec 3, 9:10 AM');
    expect(formatCopyTime(at('2025-12-03T09:10:00'), { locale: 'en', now })).toBe('Dec 3, 2025, 9:10 AM');
  });

  it('adds seconds on request', () => {
    expect(formatCopyTime(at('2026-12-10T14:32:05'), { locale: 'en', now, withSeconds: true })).toBe(
      'Today, 2:32:05 PM',
    );
  });
});

describe('buildTimeLabels', () => {
  const format = (time: number, withSeconds: boolean) => formatCopyTime(time, { locale: 'en', now, withSeconds });

  it('tells same-named copies of the same minute apart by seconds, then by an ordinal', () => {
    const labels = buildTimeLabels(
      [
        { id: 'c', name: 'Tags.beam', time: at('2026-12-10T14:32:07') },
        { id: 'b', name: 'Tags.beam', time: at('2026-12-10T14:32:07') },
        { id: 'a', name: 'Tags.beam', time: at('2026-12-10T14:32:01') },
        { id: 'other', name: 'Box.beam', time: at('2026-12-10T14:32:07') },
      ],
      format,
    );

    expect(labels.get('a')).toBe('Today, 2:32:01 PM');
    expect(labels.get('b')).toBe('Today, 2:32:07 PM');
    expect(labels.get('c')).toBe('Today, 2:32:07 PM (2)');
    // a different name needs no seconds
    expect(labels.get('other')).toBe('Today, 2:32 PM');
  });
});
