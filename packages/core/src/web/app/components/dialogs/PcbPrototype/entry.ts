export const pcbExtensions = [
  'beampcb',
  'gbr',
  'grb',
  'ger',
  'gbx',
  'gbrjob',
  'gtl',
  'gbl',
  'gko',
  'gm1',
  'drl',
  'xln',
  'xnc',
  'exc',
  'ncd',
];

const isLayer = (name: string): boolean => pcbExtensions.includes(name.toLowerCase().split('.').pop() ?? '');

export const isPcbCandidate = (file: File): boolean =>
  Boolean(file?.name && (isLayer(file.name) || /\.zip$/i.test(file.name)));

// File > Open already accepts bug reports as ZIP. Inspect names only and let the bounded reader validate contents.
async function looksLikePcbZip(file: File): Promise<boolean> {
  if (!file.slice || file.size > 10 * 1024 * 1024) return false;

  try {
    const bytes = await file.slice(-131072).arrayBuffer();
    const view = new DataView(bytes);
    const decoder = new TextDecoder();

    for (let i = 0; i <= bytes.byteLength - 46; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;

      const length = view.getUint16(i + 28, true);

      if (i + 46 + length <= bytes.byteLength && isLayer(decoder.decode(new Uint8Array(bytes, i + 46, length)))) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

export async function openPcbSet(files: File[]): Promise<boolean> {
  if (
    !files.some(({ name }) => isLayer(name)) &&
    !(files.length === 1 && /\.zip$/i.test(files[0].name) && (await looksLikePcbZip(files[0])))
  ) {
    return false;
  }

  const { showPcb } = await import('./show');

  await showPcb(files);

  return true;
}
