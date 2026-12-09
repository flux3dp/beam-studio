const IP_REGEX = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]\d|\d)){3}$/;

function checkIPFormat(str: string): boolean {
  return IP_REGEX.test(str);
}

/**
 * Clean up an IP as it is typed or pasted: copied addresses often carry spaces, and Chinese / Japanese
 * input methods produce full-width digits and periods that look the same but never match. Commas become
 * periods too: a phone's numeric keypad offers "," instead of "." where the comma is the decimal separator.
 */
export const normalizeIpInput = (str: string): string =>
  str
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[．。｡,，、]/g, '.')
    .replace(/\s+/g, '');

export default checkIPFormat;
