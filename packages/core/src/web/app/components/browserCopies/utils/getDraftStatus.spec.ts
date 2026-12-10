import langEn from '@core/app/lang/en';

import { formatCount, formatMiB } from './copyLabels';
import { getDraftStatus } from './getDraftStatus';

const t = langEn.browser_copies;
const base = {
  formatTime: (time: number) => `T${time}`,
  isCloudDocument: false,
  isDirty: true,
  isUnavailable: false,
  lastKeptAt: null,
  t,
};

describe('getDraftStatus', () => {
  it('says nothing until there is something to say', () => {
    expect(getDraftStatus({ ...base, writeState: 'idle' })).toBeNull();
    expect(getDraftStatus({ ...base, isDirty: false, isUnavailable: true, writeState: 'idle' })).toBeNull();
  });

  it('keeps the previous time while the next checkpoint is written', () => {
    expect(getDraftStatus({ ...base, writeState: 'writing' })?.text).toBe('Keeping draft…');
    expect(getDraftStatus({ ...base, lastKeptAt: 5, writeState: 'writing' })?.text).toBe('Draft kept at T5');
    expect(getDraftStatus({ ...base, lastKeptAt: 6, writeState: 'kept' })).toEqual({
      isProblem: false,
      text: 'Draft kept at T6',
    });
  });

  it('shows the last time that actually committed after a failure', () => {
    expect(getDraftStatus({ ...base, lastKeptAt: 5, writeState: 'failed' })).toEqual({
      isProblem: true,
      text: "Couldn't keep these edits. Last draft kept at T5",
    });
    expect(getDraftStatus({ ...base, writeState: 'quota' })?.text).toBe(
      'Storage is full. Remove a copy or save a file. No draft kept yet.',
    );
    expect(getDraftStatus({ ...base, writeState: 'oversize' })?.text).toMatch(/^This project exceeds 50 MiB/);
  });

  it('explains blocked storage and cloud documents once there are unsaved changes', () => {
    expect(getDraftStatus({ ...base, isUnavailable: true, writeState: 'idle' })).toEqual({
      isProblem: true,
      text: t.unavailable,
    });
    expect(getDraftStatus({ ...base, isCloudDocument: true, writeState: 'idle' })?.text).toBe(t.cloud_project);
  });
});

describe('copy labels', () => {
  it('pluralizes counts with the language rule', () => {
    expect(formatCount(1, t.draft_count_one, t.draft_count_other)).toBe('1 draft');
    expect(formatCount(3, t.recent_count_one, t.recent_count_other)).toBe('3 recent copies');
  });

  it('writes sizes in MiB', () => {
    expect(formatMiB(12 * 1024 * 1024)).toBe('12 MiB');
    expect(formatMiB(0.4 * 1024 * 1024)).toBe('0.4 MiB');
    expect(formatMiB(0)).toBe('0 MiB');
  });
});
