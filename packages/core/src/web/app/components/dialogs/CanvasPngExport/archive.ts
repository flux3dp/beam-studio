import JSZip from 'jszip';

import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';

export const pageName = (name: string, index: number) => {
  // No separators, directional overrides, trailing dots or reserved device names.
  const label = Array.from(name.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, '_'))
    .slice(0, 52)
    .join('')
    .trim()
    .replace(/[. ]+$/, '');

  return String(index + 1).padStart(2, '0') + (label ? ' - ' + label : '') + '.png';
};

export async function buildArchive(
  pages: CanvasRecord[],
  selected: ReadonlySet<string>,
  render: (page: CanvasRecord) => Promise<ArrayBuffer>,
): Promise<Blob> {
  const zip = new JSZip();
  const requested = pages.filter((page) => selected.has(page.id));

  if (
    !selected.size ||
    requested.length !== selected.size ||
    new Set(requested.map((page) => page.id)).size !== selected.size
  ) {
    throw new Error('Invalid canvas selection');
  }

  // One full-resolution raster at a time. Never publish a partial archive.
  for (const [index, page] of pages.entries()) {
    if (!selected.has(page.id)) continue;

    const data = await render(page);

    if (!data.byteLength) throw new Error('Empty PNG');

    zip.file(pageName(page.name, index), data);
  }

  return zip.generateAsync({ compression: 'STORE', type: 'blob' });
}
