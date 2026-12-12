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

export async function readDxf(file: Blob) {
  const bytes = await readBytes(file);

  // Clipboard pastes are already UTF-8, even when the original drawing declared a legacy page.
  const text = new TextDecoder().decode(bytes);
  const result = normalizeGroups(text);

  if (!text.includes('\uFFFD')) return result;

  if (result.version && Number(result.version.slice(2)) >= 1021) throw new Error('Invalid UTF-8 DXF');

  const page = result.codePage || 'ANSI_1252';
  const encoding = codePages[page] ?? page.replace(/^ANSI_/, 'windows-');

  return normalizeGroups(new TextDecoder(encoding, { fatal: true }).decode(bytes));
}
