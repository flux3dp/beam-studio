const codePages: Record<string, string> = {
  ANSI_932: 'shift_jis',
  ANSI_936: 'gbk',
  ANSI_949: 'euc-kr',
  ANSI_950: 'big5',
};

const readBytes = (file: Blob): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('DXF read cancelled'));
    reader.readAsArrayBuffer(file);
  });

// Read code/value pairs. An empty value is valid (for example, BLOCK's external reference path).
function normalizeGroups(text: string) {
  if (text.includes('\0') || text.startsWith('AutoCAD Binary DXF')) throw new Error('Binary DXF');

  const lines = text.split(/\r\n?|\n/);
  let section = '';
  let marker = '';
  let variable = '';
  let version: string | undefined;
  let codePage: string | undefined;
  let output = 0;
  let hasEntities = false;

  for (let i = 0; i < lines.length; i += 2) {
    const rawCode = lines[i].trim();

    if (!rawCode) {
      // Some exporters insert blank separators between records.
      i -= 1;
      continue;
    }

    if (!/^\d+$/.test(rawCode) || i + 1 >= lines.length) throw new Error('Invalid DXF group');

    const code = Number(rawCode);
    let value = lines[i + 1];

    if (code === 999) continue; // comments can occur even before the first entity

    if (code === 0) {
      marker = value.trim().toUpperCase();
      value = marker;
      variable = '';

      if (marker === 'ENDSEC') section = '';

      if (marker === 'EOF') break;
    } else if (code === 2 && (marker === 'SECTION' || marker === 'TABLE')) {
      value = value.trim().toUpperCase();

      if (marker === 'SECTION') {
        section = value;

        if (section === 'ENTITIES') hasEntities = true;
      }

      marker = '';
    } else if (section === 'HEADER') {
      if (code === 9) {
        variable = value.trim().toUpperCase();
        value = variable;
      } else if (variable === '$ACADVER' && code === 1) {
        const candidate = value.trim().toUpperCase();

        if (/^AC\d{4}$/.test(candidate)) version = candidate;
      } else if (variable === '$DWGCODEPAGE' && code === 3) {
        codePage = value.trim().toUpperCase();
      }
    } else if (code === 2 || code === 8) {
      // Escaped Unicode is common in layer and block names saved before R2007.
      value = value.replace(/\\U\+([\da-f]{4})/gi, (original, hex) => {
        const unit = Number.parseInt(hex, 16);

        return unit < 32 ? original : String.fromCharCode(unit);
      });
    }

    lines[output++] = String(code);
    lines[output++] = value;
  }

  if (!hasEntities || section) throw new Error('Incomplete DXF sections');

  lines.length = output;

  return { codePage, text: lines.join('\n'), version };
}

const tryDecode = (bytes: Uint8Array, encoding: string): string | undefined => {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    // Unsupported code page or invalid bytes. A literal U+FFFD is valid Unicode.
    return undefined;
  }
};

export async function readDxf(source: Blob | string) {
  // Clipboard text has already been decoded, regardless of the original drawing's code page.
  if (typeof source === 'string') return normalizeGroups(source);

  const bytes = await readBytes(source);
  const utf8 = tryDecode(bytes, 'utf-8');
  // On failure only the ASCII header fields of the replacement-decoded copy are usable.
  const result = normalizeGroups(utf8 ?? new TextDecoder().decode(bytes));
  const hasUtf8Bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

  if (hasUtf8Bom || (result.version && Number(result.version.slice(2)) >= 1021)) {
    if (utf8 === undefined) throw new Error('Invalid UTF-8 DXF');

    return result;
  }

  // A declared legacy page takes precedence for non-ASCII bytes, even if both decoders succeed.
  if (utf8 !== undefined && (!result.codePage || utf8.length === bytes.length)) return result;

  const page = result.codePage || 'ANSI_1252';
  const encoding = codePages[page] ?? page.replace(/^ANSI_/, 'windows-');
  const legacy = tryDecode(bytes, encoding);

  if (legacy !== undefined) return normalizeGroups(legacy);

  if (utf8 !== undefined) return result;

  throw new Error(`Invalid DXF encoding: ${page}`);
}
