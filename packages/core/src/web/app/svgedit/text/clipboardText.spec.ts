import { fromClipboardText, toClipboardText } from './clipboardText';

it.each(['\r\n', '\r', '\n'])('preserves line breaks for %j clipboard input', (separator) => {
  const input = document.createElement('input');

  input.value = fromClipboardText(['A', '', 'B'].join(separator));
  expect(input.value).toBe('A\u0085\u0085B');
  expect(toClipboardText(input.value)).toBe('A\n\nB');
});
