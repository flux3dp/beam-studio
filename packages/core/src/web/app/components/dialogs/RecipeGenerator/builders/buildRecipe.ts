import type { Font } from 'fontkit';

import fontFuncs, { getFontObj } from '@core/app/actions/beambox/font-funcs';
import { getBundledFont } from '@core/helpers/fonts/bundledFonts';
import getDefaultFont from '@core/helpers/fonts/getDefaultFont';

import { RECIPES } from '../recipes';
import type { FontRef, IssueMap, RecipeBuild, RecipeId, RecipeValues, TextInk } from '../types';

import { loadArtwork } from './artwork';
import { getMissingCharacters, outlineText } from './text';

/** The editor's default font: what the text uses until the user picks another face */
export const getDefaultFontRef = (): FontRef => {
  const { font_family, font_postscriptName } = getDefaultFont();

  return { family: font_family, postscriptName: font_postscriptName };
};

/**
 * Loads exactly the face asked for. A face that is not installed or cannot be downloaded gives null:
 * another face is never outlined in its place.
 */
export const loadFont = async ({ postscriptName }: FontRef): Promise<Font | null> => {
  // Outline the packaged face directly, even when the web font catalog
  // also advertises the same PostScript name through a remote URL.
  const descriptor = getBundledFont(postscriptName) ?? fontFuncs.getFontOfPostscriptName(postscriptName);

  if (descriptor?.postscriptName !== postscriptName) return null;

  try {
    return (await getFontObj(descriptor)) ?? null;
  } catch {
    return null;
  }
};

export function resolvedFont(font: FontRef): FontRef {
  const face = fontFuncs.getFontOfPostscriptName(font.postscriptName);

  return { ...font, italic: face?.italic, weight: face?.weight };
}

export type BuildOutcome = { build: RecipeBuild; ok: true } | { issues: IssueMap; ok: false };

interface BuildOptions {
  /** called before a font is loaded, so the dialog can say what it is waiting for */
  onLoadingFont?: () => void;
}

/**
 * Builds a recipe from validated values. Lettering is outlined first with one resolved face; blank text
 * skips font work entirely. Problems the user can fix come back as issues; a broken geometry throws.
 */
export const buildRecipe = async <R extends RecipeId>(
  recipe: R,
  values: RecipeValues[R],
  { onLoadingFont }: BuildOptions = {},
): Promise<BuildOutcome> => {
  let font: FontRef | null = null;
  let textPathData: null | TextInk = null;

  if (values.text) {
    font = values.font ?? getDefaultFontRef();
    onLoadingFont?.();

    const fontObj = await loadFont(font);

    if (!fontObj) return { issues: { font: { code: 'font_unavailable' } }, ok: false };

    const characters = getMissingCharacters(fontObj, values.text);

    if (characters.length > 0) return { issues: { font: { characters, code: 'missing_glyphs' } }, ok: false };

    textPathData = { d: outlineText(fontObj, values.text), em: fontObj.unitsPerEm, text: values.text };
  }

  const artwork = values.leftIcon || values.rightIcon ? await loadArtwork(values.leftIcon, values.rightIcon) : {};
  const result = RECIPES[recipe].build(values, textPathData, artwork);

  return result.ok === true ? { build: { ...result.build, font: font && resolvedFont(font) }, ok: true } : result;
};
