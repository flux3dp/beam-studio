import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';
import type { GeneralFont } from '@core/interfaces/IFont';

/** Shown characters before the list is cut to "… and N more" */
export const MAX_LISTED_CHARS = 10;

// Families that substitute their own glyphs well, kept out of the check as in font-funcs substitutedFont()
const WHITELIST_FAMILIES = ['標楷體'];
const WHITELIST_KEYWORDS = ['華康', 'Adobe', '文鼎'];
const LINE_BREAKS = new Set(['\n', '\r', '\u0085']);

interface GlyphFont {
  hasGlyphForCodePoint: (codePoint: number) => boolean;
}

export const isMissingGlyphCheckExempt = (family: null | string | undefined, text: string): boolean => {
  if (family && (WHITELIST_FAMILIES.includes(family) || WHITELIST_KEYWORDS.some((k) => family.includes(k)))) {
    return true;
  }

  // ASCII-only text is not checked, as in substitutedFont()
  return Array.from(text).every((char) => char.charCodeAt(0) <= 0x007f);
};

/** Distinct characters (code points) in first-occurrence order, line breaks excluded */
export const getDistinctChars = (text: string): string[] =>
  [...new Set(Array.from(text))].filter((char) => !LINE_BREAKS.has(char));

/** Characters of the text the font has no glyph for; null when the font cannot be read */
export const findMissingGlyphs = (fontObj: GlyphFont | null | undefined, text: string): null | string[] => {
  if (!fontObj) return null;

  try {
    return getDistinctChars(text).filter((char) => !fontObj.hasGlyphForCodePoint(char.codePointAt(0)!));
  } catch (err) {
    console.error('Unable to check the glyphs of the font:', err);

    return null;
  }
};

/**
 * Verified list of characters the font cannot display, [] when there is nothing to report (exempt
 * family, ASCII-only or every glyph present), null when inconclusive (the font could not be read).
 */
export const checkMissingGlyphs = async (
  font: GeneralFont,
  text: string,
  loadFontObj: (font: GeneralFont) => Promise<GlyphFont | undefined>,
): Promise<null | string[]> => {
  if (!text || isMissingGlyphCheckExempt(font.family, text)) return [];

  try {
    return findMissingGlyphs(await loadFontObj(font), text);
  } catch (err) {
    console.error('Unable to load the font to check its glyphs:', err);

    return null;
  }
};

/**
 * The parsed face for a passive check, without ever downloading one: the cached face, a load already in
 * flight, or a desktop font read from this computer (it has a `path`); otherwise undefined (inconclusive).
 */
export const getLoadedFontObj = async <T>(
  font: GeneralFont,
  {
    getCached,
    getInFlight,
    readLocalFont,
  }: {
    getCached: (postscriptName: string) => T | undefined;
    getInFlight: (postscriptName: string) => Promise<T | undefined> | undefined;
    readLocalFont: (font: GeneralFont) => Promise<T | undefined>;
  },
): Promise<T | undefined> => {
  const { postscriptName } = font;

  if (!postscriptName) return undefined;

  const loaded = getCached(postscriptName) ?? (await getInFlight(postscriptName));

  if (loaded) return loaded;

  return 'path' in font && typeof font.path === 'string' ? readLocalFont(font) : undefined;
};

const toVisibleChar = (char: string): string =>
  /^[\p{C}\p{Z}]$/u.test(char) ? `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}` : char;

const getListSeparator = (): string => (/^(zh|ja)/.test(i18n.getActiveLang()) ? '、' : ', ');

/** Up to ten characters joined with the language's list separator, "… and N more" beyond that */
export const formatMissingChars = (chars: string[]): string => {
  const listed = chars.slice(0, MAX_LISTED_CHARS).map(toVisibleChar).join(getListSeparator());

  if (chars.length <= MAX_LISTED_CHARS) return listed;

  return sprintf(
    i18n.lang.beambox.object_panels.text_to_path.missing_chars_more,
    listed,
    chars.length - MAX_LISTED_CHARS,
  );
};

export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Message of the convert-to-path substitution prompt (HTML). Lists the characters when the original
 * face's missing characters are verified, otherwise keeps the generic message.
 */
export const getSubstitutePopMessage = (displayName: string, missingChars: null | string[]): string => {
  const t = i18n.lang.beambox.object_panels.text_to_path;

  if (missingChars && missingChars.length > 0) {
    return sprintf(
      t.font_substitute_pop_with_chars,
      escapeHtml(formatMissingChars(missingChars)),
      escapeHtml(displayName),
    );
  }

  return sprintf(t.font_substitute_pop, escapeHtml(displayName));
};
