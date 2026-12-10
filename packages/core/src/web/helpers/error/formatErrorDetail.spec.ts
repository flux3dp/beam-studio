import { formatErrorDetail, withErrorDetail } from './formatErrorDetail';

describe('formatErrorDetail', () => {
  test('joins the machine error tokens with underscores', () => {
    expect(formatErrorDetail({ error: ['TASK_ERROR', 'FILE_BROKEN'] })).toBe('TASK_ERROR_FILE_BROKEN');
  });

  test('drops blank and non-string tokens', () => {
    expect(formatErrorDetail({ error: ['A', '', '  ', 3, null, 'B'] })).toBe('A_B');
  });

  test('is empty without a detail', () => {
    expect(formatErrorDetail({})).toBe('');
    expect(formatErrorDetail({ error: [] })).toBe('');
    expect(formatErrorDetail(undefined)).toBe('');
    expect(formatErrorDetail(new Error('x'))).toBe('');
  });

  test('escapes HTML', () => {
    expect(formatErrorDetail({ error: ['<x>', 'a&b'] })).toBe('&lt;x&gt;_a&amp;b');
  });
});

describe('withErrorDetail', () => {
  test('adds the detail on a second line', () => {
    expect(withErrorDetail('#830 Failed.', { error: ['A', 'B'] })).toBe('#830 Failed.\nA_B');
  });

  test('keeps the message alone without a detail', () => {
    const message = withErrorDetail('#830 Failed.', {});

    expect(message).toBe('#830 Failed.');
    expect(message).not.toContain('undefined');
  });
});
