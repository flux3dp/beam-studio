import isDev from '@core/helpers/is-dev';

export type ImportFileType =
  | 'ai'
  | 'beam'
  | 'bitmap'
  | 'bvg'
  | 'dxf'
  | 'js'
  | 'json'
  | 'pdf'
  | 'stl'
  | 'svg'
  | 'unknown';

/** File picker filter for the same list; `.js` is only offered where it is accepted */
export const getImportAccept = (): string =>
  ['.svg', '.bvg', '.jpg', '.jpeg', '.png', '.dxf', ...(isDev() ? ['.js'] : []), '.beam', '.ai', '.pdf', '.stl'].join(
    ',',
  );

/**
 * Which importer a file opened or dropped on the canvas goes to.
 *
 * @param path the file's path on disk, where the platform gives one (desktop app)
 */
export const getImportFileType = (file: File, path?: string): ImportFileType => {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();

  if (name.endsWith('.beam')) return 'beam';

  if (name.endsWith('.bvg')) return 'bvg';

  if (name.endsWith('.dxf') || path?.toLowerCase().endsWith('.dxf')) return 'dxf';

  if (name.endsWith('.svg') || path?.toLowerCase().endsWith('.svg')) return 'svg';

  if (name.endsWith('.stl')) return 'stl';

  if (name.endsWith('.pdf') || path?.toLowerCase().endsWith('.pdf')) return 'pdf';

  if (name.endsWith('.ai') || path?.toLowerCase().endsWith('.ai')) return 'ai';

  if (type.includes('image')) {
    if (type.includes('svg')) return 'svg';

    if (type.endsWith('dxf')) return 'dxf';

    return 'bitmap';
  }

  if (/\.(?:png|jpe?g|jpe|jif|jfif|jfi|bmp|jp2|j2k|jpf|jpx|jpm|webp)$/i.test(name)) return 'bitmap';

  if (name.endsWith('.json')) return 'json';

  // A script is run as it is, with everything the page can do: the signed-in FLUX account and the
  // connected machine. That is a developer tool, so it takes developer mode; for everyone else a
  // dropped .js is an unsupported file like any other.
  if (name.endsWith('.js') && isDev()) return 'js';

  return 'unknown';
};
