// Canvas editing uses a single-line input (which strips CR and LF) with NEL
// standing in for manual line breaks. Exchange ordinary newlines with other apps.
export const fromClipboardText = (value: string): string => value.replace(/\r\n?|\n/g, '\u0085');
export const toClipboardText = (value: string): string => value.replaceAll('\u0085', '\n');
