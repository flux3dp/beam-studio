import progressCaller from '@core/app/actions/progress-caller';
import { useStorageStore } from '@core/app/stores/storageStore';
import getUtilWS from '@core/helpers/api/utils-ws';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import isFluxPlusActive from '@core/helpers/is-flux-plus-active';
import isWeb from '@core/helpers/is-web';
import localFontHelper from '@core/implementations/localFontHelper';
import type {
  FontDescriptor,
  FontDescriptorKeys,
  FontHelper,
  GeneralFont,
  WebFont,
  WebFontCatalogEntry,
} from '@core/interfaces/IFont';

import fontNameMap from './fontNameMap';
import previewSrcMap from './fontPreviewSrc';
import monotypeFonts from './monotypeFonts';
import { onCatalogUpdate, refresh as refreshCatalog } from './webFontCatalog';
import webFonts from './webFonts';
import googleFonts from './webFonts.google';

const eventEmitter = eventEmitterFactory.createEventEmitter('font');

const fontDirectory = '/usr/share/fonts/truetype/beam-studio/';
let previewSourceMap = previewSrcMap;

const getFonts = (queryByLang?: boolean) => {
  const localFonts = localFontHelper.getAvailableFonts();
  const activeLang = i18n.getActiveLang();
  const googleLangFonts = googleFonts.getAvailableFonts(queryByLang ? activeLang : undefined);
  // Hidden catalog fonts stay in the lookup list (allFonts) so saved files keep resolving, but not in the menu.
  const webLangFonts = webFonts.getAvailableFonts(queryByLang ? activeLang : undefined, {
    includeHidden: !queryByLang,
  });

  // google font styles are applied in googleFontService.ts
  webFonts.applyStyle(webLangFonts);

  return [...localFonts, ...googleLangFonts, ...webLangFonts];
};
let visibleFontsWithoutMonotype = getFonts(true);
let allFontsWithoutMonotype = getFonts(false);

let visibleFonts: GeneralFont[] = visibleFontsWithoutMonotype;
let allFonts: GeneralFont[] = allFontsWithoutMonotype;
let monotypeLoaded = false;
const getMonotypeFonts = async (): Promise<boolean> => {
  if (!isFluxPlusActive) {
    return true;
  }

  if (monotypeLoaded) {
    return true;
  }

  const activeLang = i18n.getActiveLang();
  const res = await monotypeFonts.getAvailableFonts(activeLang);

  if (res) {
    const { monotypeLangFonts, monotypePreviewSrcMap } = res;

    allFonts = [...allFonts, ...monotypeLangFonts];
    visibleFonts = [...visibleFonts, ...monotypeLangFonts];
    previewSourceMap = { ...previewSrcMap, ...monotypePreviewSrcMap };
    monotypeLoaded = true;
    eventEmitter.emit('FONT_LIST_CHANGED');
  }

  return monotypeLoaded;
};

/** Rebuild the font lists with a newly fetched catalog, keeping Monotype fonts that already loaded. */
const applyWebFontCatalog = (entries: WebFontCatalogEntry[]): void => {
  webFonts.mergeCatalog(entries);

  const isMonotype = (font: GeneralFont) => 'hasLoaded' in font;
  const loadedMonotype = allFonts.filter(isMonotype);
  const visibleMonotype = visibleFonts.filter(isMonotype);

  visibleFontsWithoutMonotype = getFonts(true);
  allFontsWithoutMonotype = getFonts(false);
  visibleFonts = [...visibleFontsWithoutMonotype, ...visibleMonotype];
  allFonts = [...allFontsWithoutMonotype, ...loadedMonotype];
  // Listeners (TextOptions, font-funcs' families cache) reload on FONT_LIST_CHANGED.
  eventEmitter.emit('FONT_LIST_CHANGED');
};

onCatalogUpdate(applyWebFontCatalog);

/** Fetch the flux-id web font catalog (once per app start); the lists are rebuilt before this resolves. */
export const refreshWebFontCatalog = async (): Promise<void> => {
  await refreshCatalog();
};

useStorageStore.subscribe(
  (state) => state['active-lang'],
  () => {
    visibleFontsWithoutMonotype = getFonts(true);
    visibleFonts = visibleFontsWithoutMonotype;
    monotypeLoaded = false; // Reset monotype loaded state to allow reloading for new language
    getMonotypeFonts(); // Preload monotype fonts for the new language
  },
);

const findFont = (fontDescriptor: FontDescriptor): GeneralFont => {
  const localRes = localFontHelper.findFont(fontDescriptor);

  if (
    localRes &&
    (localRes.family === fontDescriptor.family || localRes.postscriptName === fontDescriptor.postscriptName)
  ) {
    return localRes;
  }

  let match = allFonts;
  let font = match[0];

  if (fontDescriptor.postscriptName) {
    const filtered = match.filter((f) => f.postscriptName === fontDescriptor.postscriptName);

    if (filtered.length) {
      match = filtered;
    }

    font = filtered[0] || font;
  }

  if (fontDescriptor.family) {
    const filtered = match.filter((f) => f.family === fontDescriptor.family);

    if (filtered.length) {
      match = filtered;
    }

    font = filtered[0] || font;
  }

  if ('italic' in fontDescriptor && fontDescriptor.italic !== undefined) {
    const filtered = match.filter((f) => f.italic === fontDescriptor.italic);

    if (filtered.length) {
      match = filtered;
    }

    font = filtered[0] || font;
  }

  if (fontDescriptor.style) {
    const filtered = match.filter((f) => f.style === fontDescriptor.style);

    if (filtered.length) {
      match = filtered;
      font = filtered[0];
    } else {
      // If exact style match not found, try smart fallback based on style patterns
      const stylePatterns = [
        fontDescriptor.style, // Try exact match first
        'Regular', // Common fallback
        'Normal', // Alternative naming
        'Book', // Another common naming
        match[0]?.style, // Use first available style as last resort
      ];

      for (const pattern of stylePatterns) {
        const styleMatch = match.filter(({ style }) => style === pattern);

        if (styleMatch.length) {
          match = styleMatch;
          font = styleMatch[0];
          break;
        }
      }
    }
  }

  if (fontDescriptor.weight) {
    const filtered = match.filter((f) => f.weight === fontDescriptor.weight);

    if (filtered.length) {
      match = filtered;
      font = filtered[0];
    } else {
      // If exact weight match not found, try smart fallback with closest weight
      const requestedWeight = fontDescriptor.weight;
      const closestWeight = [...new Set(match.map((f) => f.weight))].sort(
        (a, b) => Math.abs(requestedWeight - a) - Math.abs(requestedWeight - b),
      )[0];
      const matchedWeights = match.filter((f) => f.weight === closestWeight);

      if (matchedWeights.length > 0) {
        match = matchedWeights;
        font = matchedWeights[0];
      }
    }
  }

  return font;
};

const findFonts = (fontDescriptor: FontDescriptor): GeneralFont[] => {
  const localRes = localFontHelper.findFonts(fontDescriptor);

  if (localRes.length > 0) {
    return localRes;
  }

  const fonts = allFonts;
  const matchFamily = fontDescriptor.family ? fonts.filter((font) => font.family === fontDescriptor.family) : fonts;
  const match = matchFamily.filter((font) => {
    const keys = Object.keys(fontDescriptor);

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i] as FontDescriptorKeys;

      if (font[key] !== fontDescriptor[key]) {
        return false;
      }
    }

    return true;
  });

  return match;
};

export default {
  applyMonotypeStyle: monotypeFonts.applyStyle,
  findFont,
  findFonts,
  getAvailableFonts: ({ queryByLang = true, withoutMonotype = false } = {}) => {
    if (withoutMonotype) {
      return queryByLang ? visibleFontsWithoutMonotype : allFontsWithoutMonotype;
    }

    getMonotypeFonts();

    return queryByLang ? visibleFonts : allFonts;
  },
  getFontName(font: GeneralFont): string {
    const catalogName = font.family ? webFonts.getCatalogDisplayName(font.family) : undefined;

    if (catalogName) {
      return catalogName;
    }

    if (font.family && font.family in fontNameMap) {
      return fontNameMap[font.family] || font.family;
    }

    if (!('path' in font)) {
      return font.family;
    }

    return localFontHelper.getFontName(font) || font.family;
  },
  getMonotypeFonts,
  getMonotypeUrl: monotypeFonts.getUrlWithToken,
  async getWebFontAndUpload(postscriptName: string) {
    if (!isWeb()) {
      return true;
    }

    const utilWS = getUtilWS();
    const font = allFonts.find((f) => f.postscriptName === postscriptName) as WebFont;
    const fileName = font?.fileName || `${postscriptName}.ttf`;
    const isMonotype = font && 'hasLoaded' in font;

    if (isMonotype) {
      return false;
    }

    const fontPath = `${fontDirectory}${fileName}`;
    const isExisting = await utilWS.checkExist(fontPath);

    if (!isExisting) {
      let isCanceled = false;
      let message = i18n.lang.beambox.right_panel.object_panel.actions_panel.fetching_web_font;

      await progressCaller.openSteppingProgress({
        id: 'fetch-web-font',
        message,
        onCancel: () => {
          isCanceled = true;
        },
      });

      const { protocol } = window.location;
      // Catalog fonts carry their own URL (it may be another bucket, e.g. staging); bundled ones use the S3 path.
      const url = font?.url ?? `${protocol}//beam-studio-web.s3.ap-northeast-1.amazonaws.com/fonts/${fileName}`;
      let resp = (await fetch(url, {
        mode: 'cors',
      })) as Response;
      const contentType = resp.headers.get('content-type') as string;

      if (contentType === 'application/json') {
        console.error(await resp.json());
        progressCaller.popById('fetch-web-font');

        return false;
      }

      const contentLength = resp.headers.get('content-length') as string;
      const total = Number.parseInt(contentLength, 10);
      let loaded = 0;

      // getting progress of fetch
      resp = new Response(
        new ReadableStream({
          async start(controller) {
            const reader = resp.body?.getReader();

            if (!reader) {
              controller.close();

              return;
            }

            let done = false;

            while (!done) {
              const result = await reader.read();

              done = result.done;

              if (done) {
                break;
              }

              const { value } = result;

              if (value) {
                loaded += value.byteLength;
                progressCaller.update('fetch-web-font', {
                  percentage: (loaded / total) * 100,
                });
              }

              controller.enqueue(value);
            }
            controller.close();
          },
        }),
      );

      if (resp.status !== 200) {
        progressCaller.popById('fetch-web-font');

        return false;
      }

      const blob = await resp.blob();

      if (isCanceled) {
        progressCaller.popById('fetch-web-font');

        return false;
      }

      message = i18n.lang.beambox.right_panel.object_panel.actions_panel.uploading_font_to_machine;
      progressCaller.update('fetch-web-font', { message, percentage: 0 });
      try {
        const res = await utilWS.uploadTo(blob, fontPath, (progress: number) => {
          progressCaller.update('fetch-web-font', {
            percentage: 100 * progress,
          });
        });

        progressCaller.popById('fetch-web-font');

        if (!res || isCanceled) {
          return false;
        }
      } catch {
        progressCaller.popById('fetch-web-font');

        return false;
      }
    }

    return true;
  },
  getWebFontPreviewUrl: (fontFamily: string) =>
    webFonts.getCatalogPreviewUrl(fontFamily) || previewSourceMap[fontFamily] || null,
  usePostscriptAsFamily: (font?: FontDescriptor | string) => {
    if (getOS() !== 'MacOS' || isWeb() || !font) {
      return false;
    }

    const currentFont = typeof font === 'string' ? allFonts?.find((f) => f.postscriptName === font) : font;

    if (currentFont) {
      return 'path' in currentFont;
    }

    return false;
  },
} as FontHelper;
