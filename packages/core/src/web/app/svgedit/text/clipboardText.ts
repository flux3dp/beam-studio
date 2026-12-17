// Canvas editing uses a single-line input (which strips CR and LF) with NEL
// standing in for manual line breaks. Exchange ordinary newlines with other apps.
export const fromClipboardText = (value: string): string => value.replace(/\r\n?|\n/g, '\u0085');
export const toClipboardText = (value: string): string => value.replaceAll('\u0085', '\n');

// Native edits participate in the focused input's undo stack. Assigning
// .value directly instead clears history for the entire editing session.
export const replaceTextSelection = (input: HTMLInputElement, value: string): void => {
  if (document.activeElement !== input) return;

  if (document.execCommand?.(value ? 'insertText' : 'delete', false, value)) return;

  input.setRangeText(value, input.selectionStart!, input.selectionEnd!, 'end');
  input.dispatchEvent(new Event('input'));
};
