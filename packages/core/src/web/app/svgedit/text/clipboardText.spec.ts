import { fromClipboardText, replaceTextSelection, toClipboardText } from './clipboardText';

it.each(['\r\n', '\r', '\n'])('preserves line breaks for %j clipboard input', (separator) => {
  const input = document.createElement('input');

  input.value = fromClipboardText(['A', '', 'B'].join(separator));
  expect(input.value).toBe('A\u0085\u0085B');
  expect(toClipboardText(input.value)).toBe('A\n\nB');
});

it.each([
  ['delete', ''],
  ['insertText', '\u0085'],
  ['insertText', 'Pasted'],
])('uses native %s to preserve input history for %j', (command, value) => {
  const input = document.createElement('input');
  const previous = document.execCommand;

  document.body.appendChild(input);
  document.execCommand = jest.fn().mockReturnValue(true);
  try {
    replaceTextSelection(input, value);
    expect(document.execCommand).not.toHaveBeenCalled();
    input.focus();
    replaceTextSelection(input, value);
    expect(document.execCommand).toHaveBeenCalledWith(command, false, value);
  } finally {
    document.execCommand = previous;
    input.remove();
  }
});
