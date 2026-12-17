import FontFuncs from '@core/app/actions/beambox/font-funcs';
import { type CanvasesStoreState, useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { getGroupCanvasId } from '@core/app/svgedit/canvases/registry';
import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import { type CatalogFont, getFontDisplayName } from '@core/helpers/fonts/fontCatalog';
import fontHelper from '@core/helpers/fonts/fontHelper';

import { getGoogleFontsPreviewText } from './getGoogleFontsPreviewText';

interface FontSource {
  canvas: string;
  count: number;
  sample: string;
}

interface FamilyUsage {
  count: number;
  family: string;
  sources: Map<string, FontSource>;
}

export type FontResult = CatalogFont & {
  usage?: {
    available: boolean;
    inMenu: boolean;
    sources: FontSource[];
  };
};

const excluded = [
  'defs, symbol, clipPath, mask, marker, pattern, use',
  instanceSelector,
  '[data-params-label], [data-vt-type]:not([data-vt-type="0"])',
].join(', ');

const unquote = (name: string) =>
  name
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();

const collectDocumentFonts = (
  root: Element | null,
  { activeCanvasId, canvases }: CanvasesStoreState,
): FamilyUsage[] => {
  if (!root || !canvases.length) return [];

  const names = new Map(
    canvases.map(({ id, name }, index) => {
      const duplicate = canvases.some((other) => other.id !== id && other.name === name);

      return [id, duplicate ? `(${index + 1}) ${name}` : name] as const;
    }),
  );
  const families = new Map<string, FamilyUsage>();

  // A multi-selection moves the real objects into a temporary sibling of the layers on the active canvas.
  for (const group of root.children) {
    if (!group.matches('g.layer, g[data-tempgroup="true"]')) continue;

    const id = group.hasAttribute('data-tempgroup') ? activeCanvasId : getGroupCanvasId(group, canvases[0].id);
    const canvas = names.get(id);

    if (canvas === undefined) continue;

    for (const text of group.querySelectorAll('text')) {
      if (text.closest(excluded) || !text.textContent?.trim()) continue;

      // Read the saved family, never a computed fallback or the current text tool's default.
      const css = text.style.fontFamily || text.getAttribute('font-family') || '';
      // A comma inside a quoted family name is not a fallback separator.
      const primary = css.trim().match(/^("[^"]*"|'[^']*'|[^,]+)/)?.[0];
      const family = unquote(text.getAttribute('data-font-family') || primary || '');

      if (!family) continue;

      const key = family.toLowerCase();
      const usage = families.get(key) ?? { count: 0, family, sources: new Map<string, FontSource>() };
      const source = usage.sources.get(id);

      if (source) source.count += 1;
      else usage.sources.set(id, { canvas, count: 1, sample: getGoogleFontsPreviewText([text]) });

      usage.count += 1;
      families.set(key, usage);
    }
  }

  return [...families.values()].sort((a, b) => b.count - a.count);
};

// A web font listed in the menu may still require a download. Checking FontFace.status never requests it.
const getOfflineFamilies = () => {
  const available = new Set<string>();

  for (const font of fontHelper.getAvailableFonts({ withoutMonotype: true })) {
    if ('path' in font) available.add(font.family.toLowerCase());
  }

  for (const face of Array.from(document.fonts ?? [])) {
    if (face.status === 'loaded') available.add(unquote(face.family).toLowerCase());
  }

  return available;
};

export const getDocumentFonts = (fonts: CatalogFont[], locale: string, online: boolean): FontResult[] => {
  const families = collectDocumentFonts(document.getElementById('svgcontent'), useCanvasesStore.getState());
  const offlineFamilies = online ? undefined : getOfflineFamilies();
  const catalog = new Map(fonts.map((font) => [font.family.toLowerCase(), font]));

  return families.map(({ family, sources }) => {
    const key = family.toLowerCase();
    const match = catalog.get(key);
    const inMenu = Boolean(FontFuncs.findFontFamilyCaseInsensitive(family));
    const available = offlineFamilies ? inMenu && offlineFamilies.has(key) : inMenu || Boolean(match);

    return {
      ...(match ?? {
        category: '',
        displayName: getFontDisplayName(family, locale),
        family,
        subsets: [],
        variants: [],
      }),
      usage: { available, inMenu, sources: [...sources.values()] },
    };
  });
};
