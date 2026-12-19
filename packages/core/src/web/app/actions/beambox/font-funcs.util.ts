import { create, type Font, type Glyph } from 'fontkit';

import fontHelper from '@core/helpers/fonts/fontHelper';
import isWeb from '@core/helpers/is-web';
import type { GeneralFont, GoogleFont, WebFont } from '@core/interfaces/IFont';

/**
 * Raw bytes of every web font loaded so far, kept so exports can inline them as data-uri @font-face.
 * Populated by the loaders below; call `getFontObj()` first to make sure the font went through one.
 */
const webFontBuffers = new Map<string, Buffer>();

export const getWebFontBuffer = (postscriptName: string): Buffer | undefined => webFontBuffers.get(postscriptName);

export const loadGoogleFont = async (font: GoogleFont): Promise<Font | undefined> => {
  if (!font.binaryLoader) {
    throw new Error('Google Font binary loader is not available.');
  }

  const weight = font.weight || 400;
  const style = font.italic ? 'italic' : 'normal';

  const fontBuffer = await font.binaryLoader(font.family, weight, style);

  if (!fontBuffer) {
    throw new Error(`Failed to load Google Font binary for: ${font.family}`);
  }

  const buffer = Buffer.from(fontBuffer);

  if (buffer.length === 0) {
    throw new Error(`Buffer is empty for font ${font.family}`);
  }

  webFontBuffers.set(font.postscriptName, buffer);

  // Check font signature for debugging
  const signature = buffer.subarray(0, 4).toString('hex');
  const signatureAscii = buffer.subarray(0, 4).toString('ascii');

  // Common signatures:
  // '00010000' = TrueType
  // '4f54544f' = 'OTTO' = OpenType with CFF
  // '74746366' = 'ttcf' = TrueType Collection  // cspell:disable-line
  // '774f4646' = 'wOFF' = WOFF (shouldn't happen after decompression)
  // '774f4632' = 'wOF2' = WOFF2 (shouldn't happen after decompression)
  if (signature === '774f4646' || signature === '774f4632') {
    throw new Error(`Font still compressed (${signatureAscii}). Decompression failed.`);
  }

  let fontCollection;

  try {
    fontCollection = create(buffer);
  } catch (error) {
    console.error(`Fontkit failed to parse font ${font.family}:`, error);
    console.log('Buffer details:', {
      first10Bytes: Array.from(buffer.subarray(0, 10)),
      length: buffer.length,
      signature,
      signatureAscii,
    });

    // Provide more specific error info
    if (signature === '00000000') {
      throw new Error(`Font buffer is null/corrupted`);
    }

    throw new Error(`Fontkit parse error: ${error}`);
  }

  // Handle both single fonts and font collections (.ttc)
  if ('fonts' in fontCollection) {
    const matchedFont = fontCollection.fonts.find((f) => f.postscriptName === font.postscriptName);

    if (matchedFont) {
      return matchedFont;
    }

    console.warn(`Postscript name ${font.postscriptName} not found in collection. Returning first font.`);

    return fontCollection.fonts[0]; // Fallback to the first font
  }

  return fontCollection;
};

// --- Helper function for other Web Fonts (S3, Monotype) ---
export const loadWebFont = async (font: WebFont): Promise<Font | undefined> => {
  const { collectionIdx = 0, postscriptName } = font;
  let url: null | string | undefined;

  if ('hasLoaded' in font) {
    // Indicates a Monotype font
    url = await fontHelper.getMonotypeUrl(postscriptName!);
  } else if (font.url) {
    url = font.url;
  } else {
    // Default to S3 bucket
    const fileName = font.fileName || `${postscriptName}.ttf`;
    const protocol = isWeb() ? window.location.protocol : 'https:';

    url = `${protocol}//beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/${fileName}`;
  }

  if (!url) {
    console.error(`Could not determine a valid URL for font: ${postscriptName}`);

    return undefined;
  }

  const response = await fetch(url, { mode: 'cors' });
  const buffer = Buffer.from(await response.arrayBuffer());

  webFontBuffers.set(postscriptName!, buffer);

  const fontCollection = create(buffer);

  // Handle both single fonts and font collections (.ttc)
  if ('fonts' in fontCollection) {
    return fontCollection.fonts[collectionIdx]; // It's a collection
  }

  // It's a single font
  return fontCollection;
};

/**
 * Map every shaped glyph to the character range it covers, since glyph positions are read back from
 * the browser per character: a ligature spans several, while a mark or dot carries no codePoints at
 * all and stays on the cluster it decorates.
 */
export const getGlyphCharRanges = (glyphs: Array<Pick<Glyph, 'codePoints'>>): Array<[number, number]> => {
  let cursor = 0;
  let previous: [number, number] = [0, 0];

  return glyphs.map(({ codePoints }) => {
    const length = codePoints.reduce((sum, codePoint) => sum + (codePoint > 0xffff ? 2 : 1), 0);

    if (length === 0) return previous;

    previous = [cursor, cursor + length - 1];
    cursor += length;

    return previous;
  });
};

/**
 * Memoize a one-argument function, with `clear()` to forget every stored result. font-funcs clears its lookups when
 * the font list changes (Monotype or web font catalog arriving, language switch), so a lookup made before a font
 * existed does not keep answering with an empty list or a stand-in font.
 */
export const memoize = <T extends (arg: any) => any>(fn: T): T & { clear: () => void } => {
  let cache = new Map<Parameters<T>[0], ReturnType<T>>();
  const memoized = (arg: Parameters<T>[0]): ReturnType<T> => {
    if (cache.has(arg)) return cache.get(arg)!;

    const result = fn(arg);

    cache.set(arg, result);

    return result;
  };

  return Object.assign(memoized as T, {
    clear: () => {
      cache = new Map();
    },
  });
};

/**
 * The name the font menu shows (and searches) for a font. Naming an installed font opens its file with fontkit, so a
 * name stored from an earlier run is reused; every other font (bundled web, web font catalog, Google, Monotype) is
 * named by a cheap lookup and renamed on each rebuild, so display names edited in the catalog reach the menu.
 */
export const pickFontDisplayName = (
  font: GeneralFont,
  storedName: string | undefined,
  lookUpName: (font: GeneralFont) => unknown,
): string => {
  if ('path' in font && storedName) return storedName;

  const name = lookUpName(font);

  return typeof name === 'string' && name ? name : font.family!;
};

// SVG positions index rendered characters. Keep authored whitespace whenever
// it already matches the browser's character count (including xml:space).
export function displayedCharacters(source: string, count: number, transform: string): string {
  let text = source;

  if (source.length > count) {
    const collapsed = source.replace(/[\t\r\n ]+/g, ' ');

    for (const value of [collapsed.trim(), collapsed, collapsed.trimStart(), collapsed.trimEnd()]) {
      if (value.length !== count) continue;

      text = value;
      break;
    }
  }

  if (transform === 'uppercase') return text.toUpperCase();

  if (transform === 'lowercase') return text.toLowerCase();

  return text;
}
