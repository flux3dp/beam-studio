import i18n from '@core/helpers/i18n';

import { describeBlock } from './describeBlock';

const lang = i18n.lang;

describe('describeBlock', () => {
  test('names the machine where it is the cause, with Retry', () => {
    expect(describeBlock({ kind: 'offline' }, 'Bench B', lang)).toEqual({
      message: 'Connect Bench B to resend this job.',
      retry: true,
    });
    expect(describeBlock({ kind: 'busy' }, 'Bench B', lang)).toEqual({
      message: 'Bench B is busy. Try again when it is idle.',
      retry: true,
    });
  });

  test('sends to the original design when only it can help', () => {
    expect(describeBlock({ kind: 'setup' }, 'Bench B', lang)).toEqual({
      hint: 'Open the original design to prepare this job again.',
      message: 'The machine setup has changed.',
      retry: false,
    });
    expect(describeBlock({ kind: 'unavailable', reason: 'machine-file' }, 'Bench B', lang)?.message).toBe(
      'The saved job file is unavailable.',
    );
    expect(describeBlock({ kind: 'unavailable', reason: 'rotary' }, 'Bench B', lang)?.message).toBe(
      'Open the original design to prepare this job again.',
    );
  });

  test('says when the start went unanswered, and nothing when the user cancelled', () => {
    expect(describeBlock({ kind: 'unknown' }, 'Bench B', lang)?.message).toBe('Outcome unknown');
    expect(describeBlock({ kind: 'missing' }, 'Bench B', lang)?.message).toBe('The last job is no longer in history.');
    expect(describeBlock({ kind: 'cancelled' }, 'Bench B', lang)).toBeNull();
  });
});
