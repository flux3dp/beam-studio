import exifr from 'exifr';

// EXIF may include MakerNote buffers and thumbnail bytes. Keep human-readable tags only.
export async function readExif(src: string): Promise<Array<[string, string]>> {
  if (!src) return [];

  try {
    const fields = await exifr.parse(src, { gps: false, reviveValues: false });

    return Object.entries(fields ?? {}).flatMap(([key, value]): Array<[string, string]> => {
      if (typeof value === 'string' && value.trim()) return [[key, value.slice(0, 500)]];

      if (typeof value === 'number' && Number.isFinite(value)) return [[key, String(value)]];

      return [];
    });
  } catch {
    return [];
  }
}
