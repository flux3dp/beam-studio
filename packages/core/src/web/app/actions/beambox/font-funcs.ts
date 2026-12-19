import type * as fontkit from 'fontkit';
import { match, P } from 'ts-pattern';

import Alert from '@core/app/actions/alert-caller';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import NS from '@core/app/constants/namespaces';
import { openMachineSetup } from '@core/app/pages/InitializeMachine/EditorSetup/openMachineSetup';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useGoogleFontStore } from '@core/app/stores/googleFontStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import textedit from '@core/app/svgedit/text/textedit';
import { recalculateDimensions } from '@core/app/svgedit/transform/recalculate';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { discoverManager } from '@core/helpers/api/discover';
import SvgLaserParser from '@core/helpers/api/svg-laser-parser';
import updateElementColor from '@core/helpers/color/updateElementColor';
import type { AttributeMap } from '@core/helpers/element/attribute';
import { getAttributes, setAttributes } from '@core/helpers/element/attribute';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getBundledFont } from '@core/helpers/fonts/bundledFonts';
import fontHelper from '@core/helpers/fonts/fontHelper';
import { CLOSE_GAP_RATIO, isSingleLineFont, pathToOpenSvg } from '@core/helpers/fonts/singleLineFont';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import weldPath, { weldGlyphGroups } from '@core/helpers/path/weldPath';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import localFontHelper from '@core/implementations/localFontHelper';
import storage from '@core/implementations/storage';
import type { GeneralFont, GoogleFont, IFontQuery } from '@core/interfaces/IFont';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { appendDecorationPaths, type DecorationAdvance, decorationLines } from './font-decorations';
import {
  displayedCharacters,
  getGlyphCharRanges,
  loadGoogleFont,
  loadWebFont,
  memoize,
  pickFontDisplayName,
} from './font-funcs.util';
import { outlinePresentation } from './font-outline';
import {
  checkMissingGlyphs as checkMissingGlyphsWithLoader,
  getLoadedFontObj,
  getSubstitutePopMessage,
} from './missingGlyphs';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const svgWebSocket = SvgLaserParser({ type: 'svgeditor' });
const fontObjCache = new Map<string, fontkit.Font>();
// Track in-flight font loading promises to prevent duplicate concurrent loads
const fontLoadingPromises = new Map<string, Promise<fontkit.Font | undefined>>();

const SubstituteResult = { CANCEL_OPERATION: 0, DO_NOT_SUB: 1, DO_SUB: 2 } as const;

type SubstituteResultType = (typeof SubstituteResult)[keyof typeof SubstituteResult];

export const ConvertResult = { CANCEL_OPERATION: 0, CONTINUE: 2, UNSUPPORT: 1 } as const;
export type ConvertResultType = (typeof ConvertResult)[keyof typeof ConvertResult];

export type ConvertToTextPathResult =
  | {
      command: IBatchCommand;
      frame?: SVGGElement;
      path: SVGPathElement;
      paths: SVGPathElement[];
      status: ConvertResultType;
    }
  | { command: null; frame?: undefined; path: null; paths?: undefined; status: ConvertResultType };

type IConvertInfo = null | {
  d: string | string[];
  /** Each entry keeps the outer contour and counters of one glyph together. */
  glyphs?: string[];
  moveElement?: { x: number; y: number };
  transform: null | string;
};

let fontNameMapObj: Record<string, string> = storage.get('font-name-map') || {};

if (fontNameMapObj.navigatorLang !== navigator.language) {
  fontNameMapObj = {};
}

const fontNameMap = new Map<string, string>();

// Cache for available font families and lowercase mappings for O(1) lookup
let lowercaseFontFamilyMap: Map<string, string> | null = null;

// Cache computed family lists per variant; the underlying font list only changes
// when monotype fonts finish loading, the web font catalog arrives, or the active language changes
const familiesCache = new Map<string, { families: string[]; lowercaseMap: Map<string, string> }>();

const requestAvailableFontFamilies = ({
  queryByLang = true,
  withoutMonotype = false,
}: { queryByLang?: boolean; withoutMonotype?: boolean } = {}) => {
  const cacheKey = `${queryByLang}:${withoutMonotype}`;
  const cached = familiesCache.get(cacheKey);

  if (cached) {
    lowercaseFontFamilyMap = cached.lowercaseMap;

    return cached.families;
  }

  // get all available fonts in local
  const fonts = fontHelper.getAvailableFonts({ queryByLang, withoutMonotype });

  // Installed fonts keep their first name (naming them is costly); all others are renamed on each rebuild, unless an
  // installed font provides the same family, whose name then stays as before.
  const installedFamilies = new Set(fonts.filter((font) => 'path' in font).map((font) => font.family));

  fonts.forEach((font) => {
    const family = font.family!;

    if ('path' in font ? !fontNameMap.get(family) : !installedFamilies.has(family)) {
      fontNameMap.set(
        family,
        pickFontDisplayName(font, fontNameMapObj[family], (f) => fontHelper.getFontName(f)),
      );
    }
  });

  fontNameMap.forEach((value: string, key: string) => {
    fontNameMapObj[key] = value;
  });
  fontNameMapObj.navigatorLang = navigator.language;
  storage.set('font-name-map', fontNameMapObj);

  const fontFamilySet = new Set<string>();

  fonts.map((font) => fontFamilySet.add(font.family!));

  const sortedFamilies = Array.from(fontFamilySet).sort((a, b) =>
    String(a ?? '').localeCompare(String(b ?? ''), undefined, { sensitivity: 'base' }),
  );

  lowercaseFontFamilyMap = new Map(sortedFamilies.map((family) => [family.toLowerCase(), family]));
  familiesCache.set(cacheKey, { families: sortedFamilies, lowercaseMap: lowercaseFontFamilyMap });

  return sortedFamilies;
};

// Optimized O(1) case-insensitive font family lookup
const findFontFamilyCaseInsensitive = (family: string): string | undefined => {
  if (!lowercaseFontFamilyMap) {
    requestAvailableFontFamilies({ queryByLang: false });
  }

  return lowercaseFontFamilyMap!.get(family.toLowerCase());
};

// Only the installed-font scan is memoized: a Google font can register after a name was first looked up.
const getInstalledFontOfPostscriptName = memoize((postscriptName: string) => {
  if (getOS() === 'MacOS') {
    return fontHelper.findFont({ postscriptName });
  }

  const allFonts = fontHelper.getAvailableFonts();
  const fit = allFonts.filter((f) => f.postscriptName === postscriptName);

  return (fit.length > 0 ? fit : allFonts)[0];
});

// The lookups below are memoized too, and must forget their answers when the font list changes: a family or
// postscript name looked up before its font arrived (a web font catalog published after this build, Monotype)
// would otherwise keep an empty style list or a stand-in font for the rest of the session.
const clearFontListCaches = () => {
  familiesCache.clear();
  getInstalledFontOfPostscriptName.clear();
  requestFontsOfTheFontFamily.clear();
};

const getFontOfPostscriptName = (postscriptName: string): GeneralFont => {
  // A registered Google font wins over a bundled copy of the same face (Lobster-Regular is both): the
  // registry descriptor has no `path`, so image-based exports (thumbnails, PDF) can still inline it.
  const registered = useGoogleFontStore.getState().getRegisteredFont(postscriptName);

  if (registered) return registered;

  // An exact match in the installed / web font lists wins too: its family is what the font pickers list
  // (the web list's `lobster` vs the bundled `Lobster`), and the scan falls back to an arbitrary font on a miss.
  const installed = getInstalledFontOfPostscriptName(postscriptName);

  if (installed?.postscriptName === postscriptName) return installed;

  // Bundled fonts resolve by exact postscript name only (the stamp generator pins them per slot); they are
  // deliberately absent from the family lists, because image-based exports render through an isolated
  // document that only sees installed fonts and inlined web fonts.
  return getBundledFont(postscriptName) ?? installed;
};

const init = () => {
  getFontOfPostscriptName('ArialMT');
};

init();

// Chromium on macOS picks a local face by AppKit weight class, which is unreliable (Noto Sans
// Mono: CSS 900 lands on ExtraBold, 200 on Thin). Pin each face of the family to its postscript
// name via @font-face so family + weight resolves exactly. A face whose local() lookup fails is
// simply not added, leaving the system matching for it untouched.
const registerLocalFontFaces = (fonts: GeneralFont[]): void => {
  if (typeof FontFace === 'undefined') return;

  fonts.forEach(async (font) => {
    if (!('path' in font) || !font.postscriptName) return;

    try {
      const face = new FontFace(font.family, `local("${font.postscriptName}")`, {
        style: font.italic ? 'italic' : 'normal',
        weight: String(font.weight),
      });

      document.fonts.add(await face.load());
    } catch {
      // not resolvable by postscript name; keep system matching
    }
  });
};

const requestFontsOfTheFontFamily = memoize((family: string) => {
  const fonts = Array.from(fontHelper.findFonts({ family }));

  registerLocalFontFaces(fonts);

  return fonts;
});

eventEmitterFactory.createEventEmitter('font').on('FONT_LIST_CHANGED', clearFontListCaches);
useStorageStore.subscribe((state) => state['active-lang'], clearFontListCaches);

/** Pin the local faces of every family used by text in the document (call after a file is loaded). */
export const registerDocumentLocalFontFaces = (): void => {
  const families = new Set(
    Array.from(document.querySelectorAll('#svgcontent g.layer text, #svg_defs text'), (text) =>
      (text.getAttribute('font-family') ?? '').replace(/^['"]|['"]$/g, ''),
    ),
  );

  families.forEach((family) => family && requestFontsOfTheFontFamily(family));
};

const requestFontByFamilyAndStyle = ({ family, italic, style, weight }: IFontQuery): GeneralFont =>
  fontHelper.findFont({ family, italic, style, weight });

export const getFontObj = async (font: GeneralFont): Promise<fontkit.Font | undefined> => {
  const { postscriptName } = font;

  if (!postscriptName) {
    console.error('Font object is missing a postscriptName.', font);

    return undefined;
  }

  // 1. Check the cache first for performance
  const cachedFont = fontObjCache.get(postscriptName);

  if (cachedFont) {
    return cachedFont;
  }

  // 2. Check if this font is already being loaded (in-flight promise deduplication)
  // This prevents duplicate concurrent loads that can cause race conditions
  const existingPromise = fontLoadingPromises.get(postscriptName);

  if (existingPromise) {
    return existingPromise;
  }

  // 3. Create a new loading promise and track it
  const loadPromise = (async () => {
    try {
      const fontObject = await match(font)
        .with({ path: P.string }, (f) => localFontHelper.getLocalFont(f))
        .with({ source: 'google' }, async (f) => await loadGoogleFont(f as GoogleFont))
        .otherwise(async (f) => await loadWebFont(f));

      // Cache the loaded font
      if (fontObject) {
        fontObjCache.set(postscriptName, fontObject);
      }

      return fontObject;
    } catch (err) {
      console.error(`Unable to get fontObj for ${postscriptName}:`, err);

      return undefined;
    } finally {
      // Always clean up the in-flight promise when done (success or failure)
      fontLoadingPromises.delete(postscriptName);
    }
  })();

  // Track the promise before awaiting
  fontLoadingPromises.set(postscriptName, loadPromise);

  return loadPromise;
};

export const convertTextToPathByFontkit = (
  textElem: Element,
  fontObj: fontkit.Font | undefined,
  pathPerChar: boolean,
  /** Extra vertical scale applied to each glyph in its own frame (before it is rotated onto a path). */
  glyphScaleY = 1,
): IConvertInfo => {
  try {
    if (!fontObj) {
      throw new Error('Unable to get fontObj');
    }

    // Debug: Check if font has glyphs for the text
    const allText = textElem.textContent || '';
    const uniqueChars = [...new Set(allText)];
    const missingGlyphs = uniqueChars.filter((char) => {
      const codePoint = char.codePointAt(0);

      return codePoint !== undefined && !fontObj.hasGlyphForCodePoint(codePoint);
    });

    if (missingGlyphs.length > 0) {
      console.warn(`Font ${fontObj.postscriptName} missing glyphs for characters:`, missingGlyphs);
      console.warn(
        `Character codes:`,
        missingGlyphs.map((c) => `${c} (U+${c.codePointAt(0)?.toString(16).toUpperCase()})`),
      );
    }

    const fontSize = textedit.getFontSize(textElem as SVGTextElement);
    const sizeRatio = fontSize / fontObj.unitsPerEm;
    // Single-line fonts draw open strokes; fontkit's toSVG would close each one with an extra line.
    const isSingleLine = isSingleLineFont(textElem);
    const closeGap = fontSize * CLOSE_GAP_RATIO;
    const toSvg = (path: fontkit.Path) => (isSingleLine ? pathToOpenSvg(path, closeGap) : path.toSVG());
    const lines = decorationLines(textElem.getAttribute('text-decoration'), fontObj, fontSize * glyphScaleY);
    const d: string[] = [];
    const textPaths = textElem.querySelectorAll('textPath');

    textPaths.forEach((textPath) => {
      let alignOffset = 0;
      const text = textPath.textContent;
      const charCount = textPath.getNumberOfChars();
      const alignmentBaseline = textPath.getAttribute('alignment-baseline');
      const dominantBaseline = textPath.getAttribute('dominant-baseline');

      if (alignmentBaseline || dominantBaseline) {
        textPath.textContent = 'i';

        const { x, y } = textPath.getBBox();

        textPath.removeAttribute('alignment-baseline');
        textPath.removeAttribute('dominant-baseline');

        const { x: x2, y: y2 } = textPath.getBBox();

        alignOffset = Math.hypot(x - x2, y - y2);
        textPath.setAttribute('alignment-baseline', alignmentBaseline!);
        textPath.setAttribute('dominant-baseline', dominantBaseline!);
        textPath.textContent = text;
      }

      const run = fontObj.layout(text!);
      const { direction, glyphs, positions } = run;
      const isRtl = direction === 'rtl';

      // Debug: Check if layout produced glyphs
      if (glyphs.length === 0 && text && text.length > 0) {
        console.error(`No glyphs produced for textPath: "${text}" with font ${fontObj.postscriptName}`);
      }

      if (isRtl) {
        glyphs.reverse();
        positions.reverse();
      }

      const charRanges = getGlyphCharRanges(glyphs);
      const advances = lines.length ? Array.from<DecorationAdvance | undefined>({ length: glyphs.length }) : undefined;

      d.push(
        ...glyphs.map((char, idx) => {
          const [firstChar, lastChar] = charRanges[idx];

          if (lastChar >= charCount) return '';

          const pos = positions[idx];
          const start = textPath.getStartPositionOfChar(firstChar);
          const end = textPath.getEndPositionOfChar(lastChar);

          if ([start.x, start.y, end.x, end.y].every((v) => v === 0)) {
            return '';
          }

          const rot = (textPath.getRotationOfChar(firstChar) / 180) * Math.PI;

          if (advances) advances[idx] = { angle: rot, end, start };

          // The glyph is drawn from its leading edge: `start` in ltr, `end` in rtl. Decide per
          // character, since bidi can flip direction mid-run; on a path the advance is rotated.
          const advance = (end.x - start.x) * Math.cos(rot) + (end.y - start.y) * Math.sin(rot);
          const { x, y } = advance < 0 ? end : start;

          return toSvg(
            char.path
              .translate(pos.xOffset, pos.yOffset)
              .scale(sizeRatio, -sizeRatio * glyphScaleY)
              .translate(0, alignOffset * glyphScaleY)
              .rotate(rot)
              .translate(x, y),
          );
        }),
      );

      if (advances) {
        const aligned = lines.map(({ offset, width }) => ({ offset: offset + alignOffset * glyphScaleY, width }));

        appendDecorationPaths(d, advances, aligned, pathPerChar, isSingleLine);
      }
    });

    const root = textElem as SVGTextElement;
    // Imported SVG can place characters directly under <text>. Use the
    // root's character positions for mixed content, and never outline a nested
    // span twice. Normal editor rows keep their own per-span positioning.
    const direct =
      !textPaths.length &&
      Array.from(root.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    const rows: SVGTextPositioningElement[] = direct
      ? [root]
      : Array.from(root.querySelectorAll<SVGTSpanElement>('tspan:not(tspan tspan, textPath tspan)'));

    if (!rows.length && !textPaths.length && allText.trim()) rows.push(root);

    rows.forEach((tspan) => {
      const charCount = tspan.getNumberOfChars();

      if (!charCount) return;

      const style = getComputedStyle(tspan);
      const size = Number.parseFloat(style.fontSize) || fontSize;
      const ratio = size / fontObj.unitsPerEm;
      const vertical = style.writingMode?.startsWith('vertical');
      const baseline = vertical ? ((fontObj.ascent + fontObj.descent) * ratio) / 2 : 0;
      const rotated = vertical || root.hasAttribute('rotate') || tspan.hasAttribute('rotate');
      const stretch =
        (tspan.hasAttribute('textLength') ? tspan : root).getAttribute('lengthAdjust') === 'spacingAndGlyphs';
      const original = tspan.textContent ?? '';
      const text = displayedCharacters(original, charCount, style.textTransform);
      const decoration = tspan.style.textDecorationLine ? tspan : root;
      const rowLines = decorationLines(
        decoration.style.textDecorationLine ||
          tspan.getAttribute('text-decoration') ||
          root.getAttribute('text-decoration'),
        fontObj,
        size * glyphScaleY,
      );

      if (rowLines.length && decoration.style.textDecorationLine) {
        const thickness = getComputedStyle(decoration).textDecorationThickness;

        // Chromium paints auto CSS decorations at a tenth of an em. Preserve
        // font metrics for from-font and for the editor's SVG attributes.
        if (thickness === 'auto' || thickness?.endsWith('px')) {
          const width = thickness === 'auto' ? size / 10 : Number.parseFloat(thickness);

          for (const line of rowLines) line.width = width * glyphScaleY;
        }
      }

      // Vertical text positions every character absolutely, making each its own text chunk; the
      // browser shapes chunks in isolation, so nothing ligates and arabic loses its cursive joining.
      const isPerCharPositioned = Math.max(tspan.x.baseVal.numberOfItems, tspan.y.baseVal.numberOfItems) > 1;
      const runs = isPerCharPositioned ? Array.from(text).map((char) => fontObj.layout(char)) : [fontObj.layout(text)];
      const glyphs: fontkit.Glyph[] = [];
      const positions: fontkit.GlyphPosition[] = [];

      // fontkit emits rtl runs in visual order; flip back to logical so glyphs track char indices.
      runs.forEach(({ direction, glyphs: runGlyphs, positions: runPositions }) => {
        const isRtl = direction === 'rtl';

        glyphs.push(...(isRtl ? [...runGlyphs].reverse() : runGlyphs));
        positions.push(...(isRtl ? [...runPositions].reverse() : runPositions));
      });

      // Debug: Check if layout produced glyphs
      if (glyphs.length === 0 && text && text.length > 0) {
        console.error(`No glyphs produced for tspan: "${text}" with font ${fontObj.postscriptName}`);
      }

      const charRanges = getGlyphCharRanges(glyphs);
      const advances = rowLines.length
        ? Array.from<DecorationAdvance | undefined>({ length: glyphs.length })
        : undefined;

      d.push(
        ...glyphs.map((char, idx) => {
          const [firstChar, lastChar] = charRanges[idx];

          if (lastChar >= charCount) return '';

          const pos = positions[idx];
          const start = tspan.getStartPositionOfChar(firstChar);
          const end = tspan.getEndPositionOfChar(lastChar);

          const angle = rotated ? (tspan.getRotationOfChar(firstChar) * Math.PI) / 180 : 0;

          if (advances) advances[idx] = { angle, end, start };

          const advance = angle
            ? (end.x - start.x) * Math.cos(angle) + (end.y - start.y) * Math.sin(angle)
            : end.x - start.x;
          const { x, y } = advance < 0 ? end : start;
          const scaleX = stretch && pos.xAdvance && advance ? Math.abs(advance / pos.xAdvance) : ratio;
          const path = char.path.translate(pos.xOffset, pos.yOffset).scale(scaleX, -ratio * glyphScaleY);

          return toSvg((angle ? path.rotate(angle) : path).translate(x - baseline, y));
        }),
      );

      if (advances) appendDecorationPaths(d, advances, rowLines, pathPerChar, isSingleLine);
    });

    return { d: pathPerChar ? d : d.join(' '), glyphs: d, transform: textElem.getAttribute('transform') };
  } catch (err) {
    console.error(`Unable to handle font ${textElem.getAttribute('font-postscript')} by fontkit, ${err}`);

    return null;
  }
};

const getPathAndTransformFromSvg = async (data: any, isFilled: boolean) =>
  new Promise<{ d: string; transform: string }>((resolve) => {
    const fileReader = new FileReader();

    fileReader.onloadend = (e) => {
      const svgString = e.target!.result as string;
      const dRegex = svgString.match(/ d="([^"]+)"/g);
      const transRegex = svgString.match(/transform="([^"]+)/);
      const d = dRegex ? dRegex.map((p) => p.substring(4, p.length - 1))?.join('') : '';
      const transform = transRegex ? transRegex[1] : '';

      resolve({ d, transform });
    };

    fileReader.readAsText(data[isFilled ? 'colors' : 'strokes']);
  });

const convertTextToPathByGhost = async (
  textElem: Element,
  isFilled: boolean,
  font: GeneralFont,
): Promise<IConvertInfo> => {
  const origFontFamily = textElem.getAttribute('font-family')!;

  try {
    if ('hasLoaded' in font) {
      throw new Error('Monotype');
    }

    const web = isWeb();

    if (!web && !('path' in font)) {
      throw new Error('Web font');
    }

    if (web && !discoverManager.checkConnection()) {
      throw new Error('No connection');
    }

    const bbox = getBBox(textElem as SVGTextElement);
    const { postscriptName } = font;
    const res = await fontHelper.getWebFontAndUpload(postscriptName!);

    if (!res) {
      throw new Error('Error when uploading');
    }

    if (fontHelper.usePostscriptAsFamily(font)) {
      textElem.setAttribute('font-family', textElem.getAttribute('font-postscript')!);
    }

    await svgWebSocket.uploadPlainTextSVG(textElem, bbox);

    const outputs = await svgWebSocket.divideSVG({ scale: 1, timeout: 15000 });

    if (!outputs.res) {
      throw new Error(`Fluxsvg: ${outputs.data}`);
    }

    const convertRes = await getPathAndTransformFromSvg(outputs.data, isFilled);

    // A successful divide can still return an empty SVG. Let Fontkit try the
    // original text without applying FluxSVG's bounding-box translation.
    if (!convertRes.d.trim()) return null;

    return { ...convertRes, moveElement: bbox };
  } catch (err) {
    console.error(`Unable to handle font ${textElem.getAttribute('font-postscript')} by ghost, ${err}`);

    return null;
  } finally {
    if (fontHelper.usePostscriptAsFamily(font)) {
      textElem.setAttribute('font-family', origFontFamily);
    }
  }
};

const getUnsupportedChar = async (font: GeneralFont, textContent: string[]): Promise<null | string[]> => {
  const fontObj = await getFontObj(font);

  if (fontObj) {
    try {
      return textContent.filter((c) => !fontObj.hasGlyphForCodePoint(c.codePointAt(0)!));
    } catch (err) {
      console.error(`Unable to get unsupported characters for font ${font.postscriptName}:`, err);
    }
  }

  return textContent;
};

const substitutedFont = async (font: GeneralFont, textElement: Element) => {
  const originFont = getFontOfPostscriptName(textElement.getAttribute('font-postscript')!);
  const fontFamily = textElement.getAttribute('font-family');
  const text = textElement.textContent;

  // Escape for Whitelists
  const whiteList = ['標楷體'];
  const whiteKeyWords = ['華康', 'Adobe', '文鼎'];

  if (whiteList.includes(fontFamily!)) {
    return { font: originFont };
  }

  for (const keyword of whiteKeyWords) {
    if (fontFamily && fontFamily.includes(keyword)) {
      return { font: originFont };
    }
  }

  // if only contain basic character (123abc!@#$...), don't substitute.
  // because my Mac cannot substituteFont properly handing font like 'Windings'
  // but we have to substitute text if text contain both English and Chinese
  const textOnlyContainBasicLatin = Array.from(text!).every((char: string) => char.charCodeAt(0) <= 0x007f);

  if (textOnlyContainBasicLatin) {
    return { font: originFont };
  }
  // array of used family which are in the text

  const originPostscriptName = originFont.postscriptName;
  const fontOptions: Record<string, GeneralFont> = { originPostscriptName: font };
  const textContent = [...new Set(Array.from(text!))];
  let fontList: GeneralFont[] = [font];
  let unsupportedChar = (await getUnsupportedChar(originFont, textContent)) ?? [];

  if (unsupportedChar && unsupportedChar.length === 0) {
    return { font: originFont };
  }

  if (!isWeb()) {
    unsupportedChar = [];
    textContent.forEach((char) => {
      const sub = localFontHelper.substituteFont(originPostscriptName!, char);

      if (!sub) {
        return;
      }

      if (sub.postscriptName !== originPostscriptName) {
        unsupportedChar.push(char);
      }

      if (!fontOptions[sub.postscriptName!]) {
        fontOptions[sub.postscriptName!] = sub;
      }
    });
    fontList = Object.values(fontOptions);

    if (fontList.length === 1) {
      return { font: fontList[0], unsupportedChar };
    }

    // Test all found fonts if they contain all
    for (const font of fontList) {
      let allFit = true;

      for (const char of text ?? '') {
        const foundFont = localFontHelper.substituteFont(font.postscriptName!, char);

        if (!foundFont || font.postscriptName !== foundFont.postscriptName) {
          allFit = false;
          break;
        }
      }

      if (allFit) {
        return { font, unsupportedChar };
      }
    }
    console.error('Cannot find a font fit for all');
  }

  // Test all found fonts and Noto fonts with fontkit and select the best one
  const NotoFamilySuffixes = ['', ' TC', ' HK', ' SC', ' JP', ' KR'];

  for (const suffix of NotoFamilySuffixes) {
    const family = `Noto Sans${suffix}`;
    const res = fontHelper.findFont({ ...font, family, postscriptName: undefined });

    fontList.push(res);
  }

  let minFailure = Number.MIN_VALUE;
  let bestFont = fontList[0];

  for (const currentFont of fontList) {
    const unsupported = await getUnsupportedChar(currentFont, textContent);

    if (unsupported) {
      if (currentFont.postscriptName === font.postscriptName) {
        unsupportedChar = unsupported;
      }

      if (unsupported.length === 0) {
        return { font: currentFont, unsupportedChar };
      }

      if (unsupported.length < minFailure) {
        minFailure = unsupported.length;
        bestFont = currentFont;
      }
    }
  }

  return { font: bestFont, unsupportedChar };
};

/**
 * Characters of the text the font cannot display: [] when there is nothing to report, null when the
 * font could not be read. Uses the font object cache and in-flight loads of getFontObj.
 */
export const checkMissingGlyphs = (font: GeneralFont, text: string): Promise<null | string[]> =>
  checkMissingGlyphsWithLoader(font, text, getFontObj);

/**
 * checkMissingGlyphs for a passive check (the text panel's note): never loads a font itself. It uses a face
 * already parsed or being parsed, or on desktop a face read from this computer; anything else (a web or
 * Google font not loaded yet) is inconclusive (null), so the check never downloads a font.
 */
export const checkMissingGlyphsOfLoadedFont = (font: GeneralFont, text: string): Promise<null | string[]> =>
  checkMissingGlyphsWithLoader(font, text, (f) =>
    getLoadedFontObj(f, {
      getCached: (name) => fontObjCache.get(name),
      getInFlight: (name) => fontLoadingPromises.get(name),
      readLocalFont: getFontObj,
    }),
  );

const showSubstitutedFamilyPopup = (newFont: string, missingChars: null | string[]) =>
  new Promise<SubstituteResultType>((resolve) => {
    const LANG = i18n.lang.beambox.object_panels;
    const message = getSubstitutePopMessage(fontNameMap.get(newFont) ?? newFont, missingChars);
    const buttonLabels = [i18n.lang.alert.confirm, LANG.text_to_path.use_current_font, i18n.lang.alert.cancel];
    const callbacks = [
      () => resolve(SubstituteResult.DO_SUB),
      () => resolve(SubstituteResult.DO_NOT_SUB),
      () => resolve(SubstituteResult.CANCEL_OPERATION),
    ];

    Alert.popUp({
      buttonLabels,
      callbacks,
      message,
      primaryButtonIndex: 0,
      type: AlertConstants.SHOW_POPUP_WARNING,
    });
  });

const calculateFilled = (textElement: Element) => {
  if (Number.parseInt(textElement.getAttribute('fill-opacity')!, 10) === 0) {
    return false;
  }

  const fillAttr = textElement.getAttribute('fill')!;

  if (['#fff', '#ffffff', 'none'].includes(fillAttr)) {
    return false;
  }

  if (fillAttr || fillAttr === null) {
    return true;
  }

  return false;
};

const setTextPostscriptNameIfNeeded = (textElement: Element) => {
  if (!textElement.getAttribute('font-postscript')) {
    const font = requestFontByFamilyAndStyle({
      family: textElement.getAttribute('font-family')!,
      italic: textElement.getAttribute('font-style')! === 'italic',
      style: undefined,
      weight: Number.parseInt(textElement.getAttribute('font-weight')!, 10),
    });

    textElement.setAttribute('font-postscript', font.postscriptName!);
  }
};

const createPathElement = (d: string, textAttr: AttributeMap) => {
  const path = document.createElementNS(NS.SVG, 'path');

  setAttributes(path, {
    'stroke-dasharray': 'none',
    'stroke-opacity': '1',
    ...textAttr,
    d,
    id: svgCanvas.getNextId(),
  });
  path.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea);
  path.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea);
  svgCanvas.pathActions.fixEnd(path);

  return path;
};

const convertTextToPath = async (
  textElement: Element,
  opts?: { isSubCommand?: boolean; pathPerChar?: boolean; splitText?: boolean; weldingTexts?: boolean },
): Promise<ConvertToTextPathResult> => {
  const LANG = i18n.lang.beambox.object_panels;

  if (!textElement.textContent) {
    console.warn('Text element has no content, skipping conversion.');

    return { command: null, path: null, status: ConvertResult.CONTINUE };
  }

  await Progress.openNonstopProgress({ id: 'parsing-font', message: LANG.wait_for_parsing_font });

  const batchCmd = new history.BatchCommand('Text to Path');
  const curvedText = Boolean(textElement.textContent.trim() && textElement.querySelector('textPath'));

  try {
    const { isSubCommand = false, pathPerChar = false, splitText = false, weldingTexts = false } = opts || {};
    const globalPreference = useGlobalPreferenceStore.getState();

    setTextPostscriptNameIfNeeded(textElement);

    const origFontPostscriptName = textElement.getAttribute('font-postscript')!;
    // Get the Font object based on the PostScript name.
    let font = getFontOfPostscriptName(origFontPostscriptName);
    // Asynchronously load the font data object (e.g., using opentype.js or similar).
    let fontObj = await getFontObj(font);

    let hasUnsupportedFont = false;

    if (globalPreference['font-substitute']) {
      const { font: newFont, unsupportedChar } = await substitutedFont(font, textElement);

      if (newFont.postscriptName !== origFontPostscriptName && unsupportedChar && unsupportedChar.length > 0) {
        hasUnsupportedFont = true;

        // substitutedFont() reports the characters for its own search; list those the original face lacks
        const missingChars = await checkMissingGlyphs(font, textElement.textContent ?? '');
        const doSub = await showSubstitutedFamilyPopup(newFont.family!, missingChars);

        if (doSub === SubstituteResult.DO_SUB) {
          const changeCmd = changeAttribute(textElement, {
            'font-family': newFont.family!,
            'font-postscript': newFont.postscriptName!,
          });

          if (changeCmd) batchCmd.addSubCommand(changeCmd);

          fontObj = await getFontObj(newFont);
          font = newFont;
        } else if (doSub === SubstituteResult.CANCEL_OPERATION) {
          // User cancelled the entire operation from the popup.
          console.log('Font substitution cancelled by user.');

          // Return CANCEL status and a null path.
          return { command: null, path: null, status: ConvertResult.CANCEL_OPERATION };
        }
      }
    }

    const textAttr = getAttributes(textElement, ['data-ratiofixed', 'fill', 'fill-opacity', 'stroke', 'stroke-width']);

    if (splitText && textElement.hasAttribute('data-object-name')) {
      textAttr['data-object-name'] = textElement.getAttribute('data-object-name')!;
    }

    const isFilled = calculateFilled(textElement); // for ghost

    // Ensure fonts are loaded before calling getStartPositionOfChar/getEndPositionOfChar
    await document.fonts.ready;

    let res: IConvertInfo = null;
    const isSingleLine = isSingleLineFont(textElement);
    const decorated = /\b(?:underline|overline|line-through)\b/.test(textElement.getAttribute('text-decoration') ?? '');
    // FluxSVG closes open strokes and lacks both decoration and glyph boundaries.
    let preferGhost =
      !decorated && !pathPerChar && !isSingleLine && !splitText && globalPreference['font-convert'] === '1.0';

    if (preferGhost && fontObj) {
      try {
        const content = textElement.textContent;
        const { direction } = fontObj.layout(content);

        if (direction === 'rtl') {
          preferGhost = false;
        }
      } catch (e) {
        console.error('Test font direction failed', e);
      }
    }

    if (preferGhost) {
      if (isWeb() && !discoverManager.checkConnection()) {
        Alert.popUp({
          buttonLabels: [i18n.lang.topbar.menu.add_new_machine],
          buttonType: AlertConstants.CUSTOM_CANCEL,
          // the conversion has already ended; setup opens over the drawing
          callbacks: () => openMachineSetup(),
          caption: i18n.lang.alert.oops,
          message: i18n.lang.device_selection.no_device_web,
        });

        return { command: null, path: null, status: ConvertResult.CONTINUE };
      }

      res =
        (await convertTextToPathByGhost(textElement, isFilled, font)) ||
        convertTextToPathByFontkit(textElement, fontObj, pathPerChar);
    } else if (decorated) {
      // A failed local conversion must surface a font error instead of losing the lines.
      res = convertTextToPathByFontkit(textElement, fontObj, pathPerChar);
    } else {
      res =
        convertTextToPathByFontkit(textElement, fontObj, pathPerChar) ||
        (await convertTextToPathByGhost(textElement, isFilled, font));
    }

    const paths: SVGPathElement[] = [];
    let frame: SVGGElement | undefined;

    if (res) {
      const { d, glyphs, moveElement, transform } = res;
      const hasOutline = typeof d === 'string' ? Boolean(d.trim()) : d.some((part) => part.trim());

      if ((splitText || curvedText) && !hasOutline) throw new Error(LANG.text_to_path.retry);

      const { attributes, keepFrame } = outlinePresentation(textElement as SVGTextElement, transform, !!moveElement);

      Object.assign(textAttr, attributes);

      if (splitText && glyphs) {
        const parts = isSingleLine ? glyphs.filter((part) => part.trim()) : weldGlyphGroups(glyphs);

        for (const part of parts) paths.push(createPathElement(part, textAttr));
      } else if (typeof d === 'string') {
        // Welding unites filled areas; open strokes have none and would come out closed.
        paths.push(createPathElement(weldingTexts && !isSingleLine ? weldPath(d, glyphs) : d, textAttr));
      } else {
        // Hull framing's pathPerChar result is a transient wrapper.
        frame = document.createElementNS(NS.SVG, 'g');
        for (const part of d) paths.push(frame.appendChild(createPathElement(part, textAttr)));
      }

      // Each insert records the same stable next sibling, including on redo.
      const anchor = textElement.nextSibling;

      for (const path of frame ? [frame] : paths) {
        textElement.parentNode!.insertBefore(path, anchor);
        batchCmd.addSubCommand(new history.InsertElementCommand(path));
        updateElementColor(path, { preserveFillOpacity: true });

        if (moveElement) {
          // output of fluxsvg will locate at (0,0), so move it.
          moveElements([moveElement.x], [moveElement.y], [path], false);
        }

        // Baking placement into d alone would leave user-space effects behind.
        if (!keepFrame) recalculateDimensions(path);
      }
    } else {
      throw new Error(LANG.text_to_path.retry);
    }

    const parent = textElement.parentNode!;
    const { nextSibling } = textElement;
    const elem = parent.removeChild(textElement);

    batchCmd.addSubCommand(new history.RemoveElementCommand(elem, nextSibling!, parent));

    if (!batchCmd.isEmpty() && !isSubCommand) {
      undoManager.addCommandToHistory(batchCmd);
    }

    const finalStatus = hasUnsupportedFont ? ConvertResult.UNSUPPORT : ConvertResult.CONTINUE;

    return { command: batchCmd, frame, path: paths[0], paths, status: finalStatus };
  } catch (err) {
    if (!batchCmd.isEmpty()) batchCmd.unapply();

    Alert.popUp({
      caption: `#846 ${LANG.text_to_path.error_when_parsing_text}`,
      message: err instanceof Error ? err.message : String(err),
      type: AlertConstants.SHOW_POPUP_ERROR,
    });

    // A partial job could otherwise run the guide alone after losing the label.
    return { command: null, path: null, status: curvedText ? ConvertResult.CANCEL_OPERATION : ConvertResult.CONTINUE };
  } finally {
    Progress.popById('parsing-font');
  }
};

export default {
  convertTextToPath,
  findFontFamilyCaseInsensitive,
  fontNameMap,
  getFontOfPostscriptName,
  requestAvailableFontFamilies,
  requestFontByFamilyAndStyle,
  requestFontsOfTheFontFamily,
};
