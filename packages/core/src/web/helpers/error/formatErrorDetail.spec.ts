import { formatCodedMessage, formatErrorDetail, withErrorDetail } from './formatErrorDetail';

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

describe('formatCodedMessage', () => {
  test('puts the escaped, trimmed text after the code', () => {
    expect(formatCodedMessage('#806', '  bad <svg> path_1 & "x" \n')).toBe(
      '#806 bad &lt;svg&gt; path_1 &amp; &quot;x&quot;',
    );
  });

  test('keeps line breaks inside the text', () => {
    expect(formatCodedMessage('#806', 'line 1\nline 2')).toBe('#806 line 1\nline 2');
  });

  test('is the code alone without text', () => {
    expect(formatCodedMessage('#806', undefined)).toBe('#806');
    expect(formatCodedMessage('#807', null)).toBe('#807');
    expect(formatCodedMessage('#807', '  ')).toBe('#807');
  });

  test('stringifies an exception', () => {
    expect(formatCodedMessage('#807', new Error('<oops>'))).toBe('#807 Error: &lt;oops&gt;');
  });
});
